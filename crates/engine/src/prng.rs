/// PRNG determinístico SplitMix64 (pure u64: idêntico em x86_64, ARM e wasm32).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Rng {
    state: u64,
}

impl Rng {
    pub fn new(seed: u64) -> Self {
        Self { state: seed }
    }

    pub fn state(&self) -> u64 {
        self.state
    }

    pub fn next_u64(&mut self) -> u64 {
        self.state = self.state.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut z = self.state;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        z ^ (z >> 31)
    }

    /// Inteiro uniforme em [0, bound) sem modulo bias (rejection sampling).
    pub fn next_u64_below(&mut self, bound: u64) -> u64 {
        assert!(bound > 0, "bound deve ser > 0");
        if bound == 1 {
            return 0;
        }
        let threshold = bound.wrapping_neg() % bound;
        loop {
            let r = self.next_u64();
            if r >= threshold {
                return r % bound;
            }
        }
    }

    /// Inteiro uniforme inclusivo em [min, max].
    pub fn range_inclusive_u64(&mut self, min: u64, max: u64) -> u64 {
        assert!(min <= max, "intervalo inválido");
        let span = max - min;
        if span == u64::MAX {
            return self.next_u64();
        }
        min + self.next_u64_below(span + 1)
    }

    /// Retorna true com probabilidade `bps / 10_000`.
    pub fn chance_bps(&mut self, bps: i64) -> bool {
        if bps <= 0 {
            return false;
        }
        if bps >= 10_000 {
            return true;
        }
        (self.next_u64_below(10_000) as i64) < bps
    }

    /// Distribuição triangular simétrica inclusiva em [min_bps, max_bps].
    /// Ex.: (-2_000, 2_000) -> ±20% com apenas ~12,5% abaixo de -10%.
    pub fn triangular_bps(&mut self, min_bps: i64, max_bps: i64) -> i64 {
        assert!(min_bps <= max_bps, "intervalo inválido");
        let span = (max_bps as i128 - min_bps as i128) as u64;
        if span == 0 {
            return min_bps;
        }
        let half_low = span / 2;
        let half_high = span - half_low;
        let r1 = self.next_u64_below(half_low + 1);
        let r2 = self.next_u64_below(half_high + 1);
        (min_bps as i128 + (r1 + r2) as i128) as i64
    }

    /// Escolhe um índice com base nos pesos fornecidos (soma deve ser > 0).
    pub fn pick_weighted_index(&mut self, weights: &[u32]) -> usize {
        let total: u64 = weights.iter().map(|&w| w as u64).sum();
        assert!(total > 0, "soma dos pesos deve ser > 0");
        let mut roll = self.next_u64_below(total);
        for (idx, &w) in weights.iter().enumerate() {
            let w64 = w as u64;
            if roll < w64 {
                return idx;
            }
            roll -= w64;
        }
        unreachable!("pick_weighted_index sempre encontra um índice")
    }
}

/// Deriva uma sub-seed determinística (ex.: gerar ofertas do mercado sem tocar no RNG principal).
pub fn derive_sub_seed(base_seed: u64, cycle: u64, salt: u64) -> u64 {
    let mut r = Rng::new(
        base_seed
            ^ cycle.wrapping_mul(0x9e37_79b9_7f4a_7c15)
            ^ salt.wrapping_mul(0xbf58_476d_1ce4_e5b9),
    );
    r.next_u64()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn deterministico_para_mesma_seed() {
        let mut a = Rng::new(42);
        let mut b = Rng::new(42);
        for _ in 0..100 {
            assert_eq!(a.next_u64(), b.next_u64());
        }
    }

    #[test]
    fn triangular_respeita_limites_e_caudas() {
        let mut rng = Rng::new(123_456);
        let n = 100_000usize;
        let mut below_minus_10 = 0usize;
        let mut above_plus_10 = 0usize;
        let mut sum: i128 = 0;

        for _ in 0..n {
            let v = rng.triangular_bps(-2_000, 2_000);
            assert!((-2_000..=2_000).contains(&v));
            if v <= -1_000 {
                below_minus_10 += 1;
            }
            if v >= 1_000 {
                above_plus_10 += 1;
            }
            sum += v as i128;
        }

        let mean = sum / n as i128;
        assert!(mean.abs() < 25, "média fora do centro: {mean}");
        // Esperado ~12.500 (12,5%) em cada cauda
        assert!((11_500..=13_500).contains(&below_minus_10));
        assert!((11_500..=13_500).contains(&above_plus_10));
    }

    #[test]
    fn pick_weighted_respeita_zero() {
        let mut rng = Rng::new(7);
        for _ in 0..500 {
            let idx = rng.pick_weighted_index(&[0, 10, 0]);
            assert_eq!(idx, 1);
        }
    }

    #[test]
    fn derive_sub_seed_muda_por_ciclo() {
        assert_ne!(derive_sub_seed(99, 1, 1), derive_sub_seed(99, 2, 1));
        assert_eq!(derive_sub_seed(99, 5, 3), derive_sub_seed(99, 5, 3));
    }
}
