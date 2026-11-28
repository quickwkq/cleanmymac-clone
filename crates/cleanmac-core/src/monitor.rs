use serde::Serialize;
use std::time::Instant;
use sysinfo::{Disks, Networks, System};

#[derive(Debug, Clone, Serialize)]
pub struct Volume {
    pub name: String,
    pub mount: String,
    pub total: u64,
    pub available: u64,
    pub removable: bool,
}
#[derive(Debug, Clone, Serialize)]
pub struct SystemSnapshot {
    pub cpu_percent: f32,
    pub memory_total: u64,
    pub memory_used: u64,
    pub swap_used: u64,
    pub uptime_seconds: u64,
    pub download_per_second: f64,
    pub upload_per_second: f64,
    pub volumes: Vec<Volume>,
}

pub fn sample() -> SystemSnapshot {
    let mut system = System::new();
    system.refresh_cpu_usage();
    system.refresh_memory();
    let mut networks = Networks::new_with_refreshed_list();
    let started = Instant::now();
    std::thread::sleep(
        sysinfo::MINIMUM_CPU_UPDATE_INTERVAL.max(std::time::Duration::from_millis(250)),
    );
    system.refresh_cpu_usage();
    networks.refresh(true);
    let seconds = started.elapsed().as_secs_f64();
    let (mut received, mut sent) = (0, 0);
    for (name, network) in &networks {
        if name.starts_with("lo") {
            continue;
        }
        received += network.received();
        sent += network.transmitted();
    }
    SystemSnapshot {
        cpu_percent: system.global_cpu_usage(),
        memory_total: system.total_memory(),
        memory_used: system.used_memory(),
        swap_used: system.used_swap(),
        uptime_seconds: System::uptime(),
        download_per_second: rate(received, seconds),
        upload_per_second: rate(sent, seconds),
        volumes: Disks::new_with_refreshed_list()
            .list()
            .iter()
            .map(|disk| Volume {
                name: disk.name().to_string_lossy().into_owned(),
                mount: disk.mount_point().to_string_lossy().into_owned(),
                total: disk.total_space(),
                available: disk.available_space(),
                removable: disk.is_removable(),
            })
            .collect(),
    }
}
fn rate(bytes: u64, seconds: f64) -> f64 {
    if seconds > 0.0 && seconds.is_finite() {
        bytes as f64 / seconds
    } else {
        0.0
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rates_use_elapsed_time_and_handle_invalid_intervals() {
        assert_eq!(rate(1024, 0.5), 2048.0);
        assert_eq!(rate(1, 0.0), 0.0);
        assert_eq!(rate(1, f64::NAN), 0.0);
    }
    #[test]
    fn real_system_sample_has_consistent_totals() {
        let snapshot = sample();
        assert!(snapshot.memory_total > 0);
        assert!(snapshot.memory_used <= snapshot.memory_total);
        assert!(snapshot.cpu_percent.is_finite());
        assert!(snapshot.download_per_second.is_finite());
        assert!(snapshot.volumes.iter().all(|v| v.available <= v.total));
    }
}
