use axum::{
    extract::{DefaultBodyLimit, Request},
    http::{header, StatusCode},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{get as axum_get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{collections::BTreeSet, sync::OnceLock, time::Duration};
use tokio::sync::Semaphore;

const EXPIRES: i64 = 1_798_779_600; // 2027-01-01 00:00 America/New_York
const OSRM: &str = "https://router.project-osrm.org";
const CENSUS: &str = "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress";
const SOURCE: &str = "https://purcellvilleva.gov/DocumentCenter/View/14477/2026-Holiday-Lights-Tour-Scavenger-Hunt-and-Map";
static CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
static DISPLAYS: OnceLock<Vec<Display>> = OnceLock::new();
static ACTIVE_ROUTES: Semaphore = Semaphore::const_new(1);

#[derive(Clone, Deserialize, Serialize)]
struct Display {
    id: usize,
    address: String,
    lat: f64,
    lon: f64,
}

#[derive(Deserialize)]
struct PlanRequest {
    start: String,
    displays: Vec<usize>,
}

#[derive(Clone, Serialize)]
struct Point {
    address: String,
    lat: f64,
    lon: f64,
}

#[derive(Deserialize)]
struct MatrixResponse {
    durations: Vec<Vec<Option<f64>>>,
}

type ApiError = (StatusCode, Json<Value>);

fn error(code: StatusCode, msg: &'static str) -> ApiError {
    (code, Json(json!({"error": msg})))
}

fn upstream() -> ApiError {
    error(
        StatusCode::BAD_GATEWAY,
        "The road service didn’t finish. Try again in a moment.",
    )
}

fn expired_at(ts: i64) -> bool {
    ts >= EXPIRES
}

pub async fn season_gate(req: Request, next: Next) -> Response {
    if expired_at(chrono::Utc::now().timestamp()) {
        return (
            StatusCode::GONE,
            [(header::CACHE_CONTROL, "no-store")],
            "The 2026 Purcellville Holiday Lights planner is no longer available.",
        )
            .into_response();
    }
    let mut response = next.run(req).await;
    // Only the scoped PWA may keep a copy; normal HTTP caches must not
    // serve this seasonal page after the server turns it off.
    response.headers_mut().insert(
        header::CACHE_CONTROL,
        header::HeaderValue::from_static("no-store"),
    );
    response
}

pub fn api<S: Clone + Send + Sync + 'static>() -> Router<S> {
    Router::new()
        .route("/api/holiday-lights/displays", axum_get(displays))
        .route("/api/holiday-lights/plan", post(plan))
        .layer(DefaultBodyLimit::max(4096))
        .layer(middleware::from_fn(season_gate))
}

fn list() -> &'static [Display] {
    DISPLAYS.get_or_init(|| {
        serde_json::from_str(include_str!("holiday_lights_data.json"))
            .expect("valid checked-in town display data")
    })
}

async fn displays() -> impl IntoResponse {
    (
        [(header::CACHE_CONTROL, "public, max-age=60")],
        Json(json!({
            "year": 2026, "source": SOURCE, "displays": list(),
            "tiles":"https://tile.openstreetmap.org/{z}/{x}/{y}.png",
            "attribution": "&copy; <a href=\"https://www.openstreetmap.org/copyright\">OpenStreetMap contributors</a>"
        })),
    )
}

fn client() -> &'static reqwest::Client {
    CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            .user_agent("WesternLoudounCoop-HolidayLights/2026")
            .connect_timeout(Duration::from_secs(5))
            .timeout(Duration::from_secs(11))
            .build()
            .expect("HTTP client")
    })
}

async fn get(url: &str) -> Result<Value, ApiError> {
    client()
        .get(url)
        .send()
        .await
        .map_err(|_| upstream())?
        .error_for_status()
        .map_err(|_| upstream())?
        .json()
        .await
        .map_err(|_| upstream())
}

fn coords(lat: f64, lon: f64) -> Option<Point> {
    if !(-90.0..=90.0).contains(&lat) || !(-180.0..=180.0).contains(&lon) {
        None
    } else {
        Some(Point {
            address: String::new(),
            lat,
            lon,
        })
    }
}

async fn origin(s: &str) -> Result<Point, ApiError> {
    if let Some((a, b)) = s.split_once(',') {
        if let (Ok(lat), Ok(lon)) = (a.trim().parse::<f64>(), b.trim().parse::<f64>()) {
            return coords(lat, lon).ok_or_else(|| {
                error(
                    StatusCode::BAD_REQUEST,
                    "Those coordinates are out of range.",
                )
            });
        }
    }
    let url = format!(
        "{CENSUS}?address={}&benchmark=Public_AR_Current&format=json",
        urlencoding::encode(s)
    );
    let v = get(&url).await?;
    let matches = v
        .pointer("/result/addressMatches")
        .and_then(Value::as_array)
        .ok_or_else(upstream)?;
    if matches.len() != 1 {
        return Err(error(
            StatusCode::BAD_REQUEST,
            "Enter a full US street address, with city and state, or latitude, longitude.",
        ));
    }
    let lat = matches[0]
        .pointer("/coordinates/y")
        .and_then(Value::as_f64)
        .ok_or_else(upstream)?;
    let lon = matches[0]
        .pointer("/coordinates/x")
        .and_then(Value::as_f64)
        .ok_or_else(upstream)?;
    let mut p = coords(lat, lon).ok_or_else(upstream)?;
    p.address = s.to_owned();
    Ok(p)
}

fn osrm_url(service: &str, points: &[Point], ids: &[usize], curb: bool, params: &str) -> String {
    let path = ids
        .iter()
        .map(|&i| format!("{:.6},{:.6}", points[i].lon, points[i].lat))
        .collect::<Vec<_>>()
        .join(";");
    let mut url = format!("{OSRM}/{service}/v1/driving/{path}?{params}");
    if curb {
        url.push_str("&approaches=");
        url.push_str(
            &ids.iter()
                .map(|&i| if i == 0 { "unrestricted" } else { "curb" })
                .collect::<Vec<_>>()
                .join(";"),
        );
    }
    url
}

async fn matrix(points: &[Point], curb: bool) -> Result<Vec<Vec<f64>>, ApiError> {
    let ids: Vec<_> = (0..points.len()).collect();
    let data = get(&osrm_url(
        "table",
        points,
        &ids,
        curb,
        "annotations=duration",
    ))
    .await?;
    let raw: MatrixResponse = serde_json::from_value(data).map_err(|_| upstream())?;
    if raw.durations.len() != ids.len() || raw.durations.iter().any(|r| r.len() != ids.len()) {
        return Err(upstream());
    }
    Ok(raw
        .durations
        .into_iter()
        .map(|r| r.into_iter().map(|v| v.unwrap_or(f64::INFINITY)).collect())
        .collect())
}

fn tour_cost(m: &[Vec<f64>], p: &[usize]) -> f64 {
    p.windows(2).map(|v| m[v[0]][v[1]]).sum()
}

// Bounded multi-start nearest-neighbor + directed 2-opt. Re-evaluates every
// reversed edge, not just endpoints. The full-road audit picks the result.
fn candidate(m: &[Vec<f64>]) -> Option<Vec<usize>> {
    let n = m.len();
    let mut starts: Vec<_> = (1..n).collect();
    starts.sort_by(|&a, &b| m[0][a].total_cmp(&m[0][b]));
    let mut best = None::<(f64, Vec<usize>)>;
    for s in starts.into_iter().take(8) {
        if !m[0][s].is_finite() {
            continue;
        }
        let mut used = vec![false; n];
        used[0] = true;
        used[s] = true;
        let mut p = vec![0, s];
        while p.len() < n {
            let x = *p.last().unwrap_or(&0);
            let j = (1..n)
                .filter(|&i| !used[i] && m[x][i].is_finite())
                .min_by(|&a, &b| m[x][a].total_cmp(&m[x][b]));
            let Some(j) = j else { break };
            used[j] = true;
            p.push(j);
        }
        if p.len() != n {
            continue;
        }
        p.push(0);
        let mut running = tour_cost(m, &p);
        if !running.is_finite() {
            continue;
        }
        for _ in 0..15 {
            let mut move_to = None;
            let mut lower = running;
            for a in 1..n {
                for b in a + 1..n {
                    p[a..=b].reverse();
                    let v = tour_cost(m, &p);
                    p[a..=b].reverse();
                    if v + 1e-7 < lower {
                        lower = v;
                        move_to = Some((a, b));
                    }
                }
            }
            let Some((a, b)) = move_to else { break };
            p[a..=b].reverse();
            running = lower;
        }
        if best.as_ref().is_none_or(|x| running < x.0) {
            best = Some((running, p));
        }
    }
    best.map(|x| x.1)
}

struct Ranked {
    turns: usize,
    right: usize,
    seconds: f64,
    meters: f64,
    geom: Value,
    path: Vec<usize>,
}

fn maneuver(step: &Value, key: &str) -> Option<i64> {
    step.get("maneuver")?.get(key)?.as_i64()
}

fn rank(route: &Value, path: Vec<usize>) -> Option<Ranked> {
    let legs = route.get("legs")?.as_array()?;
    if legs.len() != path.len() - 1 {
        return None;
    }
    let arr = |i: usize| legs[i].get("steps")?.as_array()?.last();
    let dep = |i: usize| legs[i].get("steps")?.as_array()?.first();
    let mut turns = legs
        .iter()
        .filter_map(|l| l.get("steps").and_then(Value::as_array))
        .flatten()
        .filter(|s| {
            let t = s.pointer("/maneuver/type").and_then(Value::as_str);
            s.pointer("/maneuver/modifier").and_then(Value::as_str) == Some("uturn")
                && t != Some("arrive")
                && t != Some("depart")
        })
        .count();
    let mut right = 0;
    for k in 0..legs.len() - 1 {
        if let (Some(a), Some(d)) = (arr(k), dep(k + 1)) {
            right += usize::from(
                a.pointer("/maneuver/modifier").and_then(Value::as_str) == Some("right"),
            );
            let enough_distance = [k, k + 1].iter().all(|&j| {
                legs[j]
                    .get("distance")
                    .and_then(Value::as_f64)
                    .unwrap_or(0.0)
                    >= 5.0
            });
            if let (Some(a), Some(d)) =
                (maneuver(a, "bearing_before"), maneuver(d, "bearing_after"))
            {
                if enough_distance && ((a - d + 540).rem_euclid(360) - 180).abs() >= 150 {
                    turns += 1
                }
            }
        }
    }
    let geom = route.get("geometry")?.clone();
    if geom.get("type").and_then(Value::as_str) != Some("LineString")
        || geom.get("coordinates")?.as_array()?.len() < 2
    {
        return None;
    }
    Some(Ranked {
        turns,
        right,
        seconds: route.get("duration")?.as_f64()?,
        meters: route.get("distance")?.as_f64()?,
        geom,
        path,
    })
}

fn apple_links(points: &[Point], path: &[usize]) -> Vec<String> {
    let n = path.len() - 1;
    let legs = n.div_ceil(12);
    let label = |i: usize| {
        if points[i].address.is_empty() {
            format!("{:.6},{:.6}", points[i].lat, points[i].lon)
        } else {
            points[i].address.clone()
        }
    };
    (0..legs)
        .map(|i| {
            let a = i * n / legs;
            let b = (i + 1) * n / legs;
            let mut u = format!(
                "https://maps.apple.com/directions?mode=driving&source={}&destination={}",
                urlencoding::encode(&label(path[a])),
                urlencoding::encode(&label(path[b]))
            );
            for &j in &path[a + 1..b] {
                u.push_str("&waypoint=");
                u.push_str(&urlencoding::encode(&label(j)));
            }
            u
        })
        .collect()
}

async fn compute(start: &str, selected: Vec<Display>) -> Result<Value, ApiError> {
    let origin = origin(start).await?;
    let mut points = vec![origin.clone()];
    points.extend(selected.iter().map(|s| Point {
        address: s.address.clone(),
        lat: s.lat,
        lon: s.lon,
    }));
    let mut moves = BTreeSet::new();
    // Use both departure models, and let maneuvers select among the audited routes.
    for curb in [false, true] {
        let m = matrix(&points, curb).await?;
        if let Some(p) = candidate(&m) {
            moves.insert((p.clone(), curb));
            let reversed = p.into_iter().rev().collect::<Vec<_>>();
            if tour_cost(&m, &reversed).is_finite() {
                moves.insert((reversed, curb));
            }
        }
        tokio::time::sleep(Duration::from_secs(1)).await;
    }
    let mut best = None::<Ranked>;
    for (p, curb) in moves {
        let url = osrm_url(
            "route",
            &points,
            &p,
            curb,
            "steps=true&overview=full&geometries=geojson&continue_straight=true",
        );
        if let Ok(v) = get(&url).await {
            if let Some(r) = v.pointer("/routes/0").and_then(|r| rank(r, p)) {
                if best.as_ref().is_none_or(|b| {
                    (r.turns, std::cmp::Reverse(r.right), r.seconds)
                        < (b.turns, std::cmp::Reverse(b.right), b.seconds)
                }) {
                    best = Some(r);
                }
            }
        }
        tokio::time::sleep(Duration::from_secs(1)).await;
    }
    let r = best.ok_or_else(|| {
        error(
            StatusCode::BAD_GATEWAY,
            "No driving loop was found from that start.",
        )
    });
    let r = r?;
    let visits: Vec<_> = r.path[1..r.path.len() - 1]
        .iter()
        .map(|&i| &selected[i - 1])
        .collect();
    Ok(
        json!({"visits":visits,"start":origin,"geometry":r.geom,"links":apple_links(&points,&r.path),
              "meters":r.meters,"seconds":r.seconds,"turnarounds":r.turns,"right_side":r.right}),
    )
}

async fn plan(Json(input): Json<PlanRequest>) -> Result<impl IntoResponse, ApiError> {
    let s = input.start.trim();
    if s.is_empty()
        || s.len() > 300
        || input.displays.is_empty()
        || input.displays.len() > list().len()
    {
        return Err(error(
            StatusCode::BAD_REQUEST,
            "Enter a starting address and select at least one display.",
        ));
    }
    let unique: BTreeSet<_> = input.displays.iter().copied().collect();
    if unique.len() != input.displays.len() || unique.iter().any(|&i| i == 0 || i > list().len()) {
        return Err(error(
            StatusCode::BAD_REQUEST,
            "Select valid displays without duplicates.",
        ));
    }
    let permit = ACTIVE_ROUTES.try_acquire().map_err(|_| {
        error(
            StatusCode::TOO_MANY_REQUESTS,
            "Another drive is running. Try again shortly.",
        )
    })?;
    let selected = unique.into_iter().map(|i| list()[i - 1].clone()).collect();
    let result = tokio::time::timeout(Duration::from_secs(52), compute(s, selected))
        .await
        .map_err(|_| {
            error(
                StatusCode::GATEWAY_TIMEOUT,
                "Routing timed out. Try again shortly.",
            )
        })??;
    drop(permit);
    Ok(([(header::CACHE_CONTROL, "no-store")], Json(result)))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn cutoff_is_inclusive() {
        assert!(!expired_at(EXPIRES - 1));
        assert!(expired_at(EXPIRES));
    }
    #[test]
    fn listed_once_and_links_are_phone_sized() {
        assert_eq!(
            list().iter().map(|d| d.id).collect::<Vec<_>>(),
            (1..=28).collect::<Vec<_>>()
        );
        let p = vec![coords(39.0, -77.0).unwrap(); 29];
        let mut path: Vec<_> = (0..29).collect();
        path.push(0);
        let links = apple_links(&p, &path);
        assert_eq!(links.len(), 3);
        assert_eq!(
            links
                .iter()
                .map(|l| l.matches("&waypoint=").count())
                .sum::<usize>(),
            26
        );
        assert!(links.iter().all(|l| l.matches("&waypoint=").count() <= 11));
    }
    #[test]
    fn directed_search_makes_a_closed_tour() {
        let m = vec![
            vec![0., 1., 20., 10.],
            vec![20., 0., 1., 20.],
            vec![20., 20., 0., 1.],
            vec![1., 20., 20., 0.],
        ];
        assert_eq!(candidate(&m), Some(vec![0, 1, 2, 3, 0]));
    }
}
