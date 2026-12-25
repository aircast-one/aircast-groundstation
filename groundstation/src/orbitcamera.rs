use std::sync::atomic::{AtomicU64, Ordering};

pub const FOV_DEG: f64 = 60.0;
const FOLLOW_RANGE_PER_HEIGHT: f64 = 4.0;
pub const FOLLOW_RANGE_M: (f64, f64) = (150.0, 1000.0);

static SHOWN_RANGE: AtomicU64 = AtomicU64::new(0);

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Orbit {
    pub heading: f64,
    pub tilt: f64,
    pub range: f64,
    pub focus: Option<(f64, f64)>,
    pub resting: bool,
    pub framed: bool,
}

pub const START: Orbit = Orbit {
    heading: 0.0,
    tilt: 15.0,
    range: 500.0,
    focus: None,
    resting: false,
    framed: true,
};

impl Orbit {
    pub fn around(self, aircraft: bool) -> Orbit {
        let focus = self.focus.filter(|_| !(self.resting && aircraft));
        Orbit {
            focus,
            resting: self.resting && focus.is_some(),
            ..self
        }
    }

    pub fn at_height(self, above_ground: Option<f64>) -> Orbit {
        match (self.framed, self.focus, above_ground) {
            (true, None, Some(height)) => Orbit {
                range: (FOLLOW_RANGE_PER_HEIGHT * height.max(0.0))
                    .clamp(FOLLOW_RANGE_M.0, FOLLOW_RANGE_M.1),
                ..self
            },
            _ => self,
        }
    }
}

pub fn current() -> Orbit {
    crate::modules::INSTALLED
        .iter()
        .find_map(|module| (module.map.orbit)())
        .unwrap_or(START)
}

pub fn shown(range: f64) {
    SHOWN_RANGE.store(range.to_bits(), Ordering::Relaxed);
}

pub fn shown_range() -> Option<f64> {
    Some(f64::from_bits(SHOWN_RANGE.load(Ordering::Relaxed))).filter(|range| *range > 0.0)
}
