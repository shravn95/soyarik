#!/usr/bin/env python3
"""
Zero-token local photo extractor for Soyarik book scans (data/book1.pdf).

Uses pure numpy + Pillow (no OpenCV/PyMuPDF/AI tokens required):
1. Reads each lossless 2000x~1550 page JPEG extracted via `pdfimages -j`.
2. Splits the 2-page spread into left and right half-pages.
3. Finds the exact tilted header-bottom and row-5-bottom rules using grayscale
   darkness, horizontal dip, and alternating row-color transitions (yellow <->
   lavender-pink), ensuring row 5 never stops early inside dense text.
4. Detects all 4 interior horizontal row dividers jointly with tilt correction
   (evaluating each divider at the photo column's x-center rather than the text
   column center) and strong equal-spacing regularization via dynamic programming.
5. Detects the exact photo column borders using the book's invariant 3-line
   signature: [sr_left (+~44px) photo_left (+~200px) photo_right], then fits a
   smooth curve across the 5 rows to handle curved/bowed open-book left pages
   (e.g. p22, p33) as well as sharply tilted single scans (e.g. p46).
6. Refines each crop by trimming printed black grid lines, outer white margins,
   and any stray neighboring-row pastel gutter band + sliver at top/bottom.
7. Flags flat/blank/dark/odd-dimension crops cleanly in review.html.
"""

from __future__ import annotations

import html
import json
from collections import defaultdict
from pathlib import Path

import numpy as np
from PIL import Image

REPO_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = REPO_ROOT / "data"
OUT_DIR = DATA_DIR / "extracted_photos"
RAW_PAGES_DIR = OUT_DIR / "raw_pages"
PAGE_MAP_PATH = OUT_DIR / "page_map.json"


def to_gray(arr: np.ndarray) -> np.ndarray:
    return (
        0.299 * arr[:, :, 0].astype(np.float32)
        + 0.587 * arr[:, :, 1].astype(np.float32)
        + 0.114 * arr[:, :, 2].astype(np.float32)
    )


def horiz_dark_dip(gray: np.ndarray, win: int = 15) -> np.ndarray:
    """Enhance thin dark vertical lines relative to their horizontal neighborhood."""
    pad = win // 2
    padded = np.pad(gray, ((0, 0), (pad, pad)), mode="edge")
    cs = np.cumsum(padded, axis=1)
    local_bg = (cs[:, win:] - cs[:, :-win]) / float(win)
    if local_bg.shape[1] < gray.shape[1]:
        local_bg = np.pad(local_bg, ((0, 0), (0, gray.shape[1] - local_bg.shape[1])), mode="edge")
    return np.clip(local_bg - gray, 0.0, 80.0)


def vert_dark_dip(gray: np.ndarray, win: int = 15) -> np.ndarray:
    """Enhance thin dark horizontal lines relative to their vertical neighborhood."""
    pad = win // 2
    padded = np.pad(gray, ((pad, pad), (0, 0)), mode="edge")
    cs = np.cumsum(padded, axis=0)
    local_bg = (cs[win:, :] - cs[:-win, :]) / float(win)
    if local_bg.shape[0] < gray.shape[0]:
        local_bg = np.pad(local_bg, ((0, gray.shape[0] - local_bg.shape[0]), (0, 0)), mode="edge")
    return np.clip(local_bg - gray, 0.0, 80.0)


def find_header_bottom(gray: np.ndarray, x0: int, x1: int) -> tuple[int, float]:
    """
    Find (y_top_center, slope_dy) of the bottom edge of the thick dark maroon
    column header bar across [x0, x1]. Returns y at x_mid and dy = y(x1) - y(x0).
    """
    h = gray.shape[0]
    top_hi = int(h * 0.22)
    # Split [x0, x1] into 6 vertical strips to fit the tilted header bottom line cleanly
    xs = np.linspace(x0, x1, 7, dtype=np.int32)
    pts_x: list[float] = []
    pts_y: list[float] = []
    for i in range(6):
        sx0, sx1 = int(xs[i]), int(xs[i + 1])
        if sx1 <= sx0 + 10:
            continue
        rm = gray[:top_hi, sx0:sx1].mean(axis=1)
        thr = np.percentile(rm, 30)
        ys = np.where(rm < thr)[0]
        if ys.size >= 16:
            splits = np.where(np.diff(ys) > 8)[0] + 1
            bands = [b for b in np.split(ys, splits) if len(b) >= 16]
            if bands:
                best = max(bands, key=len)
                pts_x.append(0.5 * (sx0 + sx1))
                pts_y.append(float(best[-1]) + 1.0)

    if len(pts_x) >= 3:
        px = np.array(pts_x, dtype=np.float32)
        py = np.array(pts_y, dtype=np.float32)
        # Robust linear fit (drop worst outliers via median residual)
        slope, intercept = np.polyfit(px, py, 1)
        resid = np.abs(py - (slope * px + intercept))
        keep = resid <= max(6.0, float(np.median(resid)) * 2.2)
        if keep.sum() >= 3:
            slope, intercept = np.polyfit(px[keep], py[keep], 1)
        slope = float(np.clip(slope, -0.09, 0.09))
        x_mid = 0.5 * (x0 + x1)
        y_mid = int(round(slope * x_mid + intercept))
        return y_mid, float(slope * (x1 - x0))

    # Fallback: straight projection
    rm = gray[:top_hi, x0:x1].mean(axis=1)
    ys = np.where(rm < np.percentile(rm, 30))[0]
    if ys.size >= 18:
        splits = np.where(np.diff(ys) > 8)[0] + 1
        bands = [b for b in np.split(ys, splits) if len(b) >= 18]
        if bands:
            return int(max(bands, key=len)[-1]) + 1, 0.0
    return int(h * 0.125), 0.0


def build_tilted_row_profile(
    arr: np.ndarray,
    gray: np.ndarray,
    x0: int,
    x1: int,
    y_lo: int,
    y_hi: int,
    expected_slope: float,
) -> tuple[np.ndarray, float, float]:
    """
    Build a combined horizontal-divider score profile (rule darkness + thin dip
    + alternating row-color transition) across [x0, x1], sweeping tilt slope
    near expected_slope. Returns (score_1d, best_slope_per_px, mean_gray_1d).
    """
    h, w = gray.shape
    y_lo = max(0, y_lo)
    y_hi = min(h, y_hi)
    n_y = y_hi - y_lo
    x_mid = 0.5 * (x0 + x1)

    # Sample ~60 columns evenly across [x0, x1] for speed
    sx = np.linspace(x0, min(w - 1, x1 - 1), 64).astype(np.int32)
    dx_rel = sx - x_mid

    # Precompute vertical dark dip image on the band
    band_lo = max(0, y_lo - 48)
    band_hi = min(h, y_hi + 48)
    g_band = gray[band_lo:band_hi, sx]
    v_dip = vert_dark_dip(g_band, win=15)
    # Also compute background-only RGB (25th-75th percentile trim ignores black text!)
    rgb_band = arr[band_lo:band_hi, sx, :].astype(np.float32)

    base_ys = np.arange(y_lo, y_hi, dtype=np.float32) - band_lo
    slopes = np.linspace(expected_slope - 0.035, expected_slope + 0.035, 15, dtype=np.float32)

    best_energy = -1.0
    best_slope = expected_slope
    best_profile = np.zeros(n_y, dtype=np.float32)
    best_mean_g = np.full(n_y, 200.0, dtype=np.float32)

    for s in slopes:
        yi = np.clip(np.rint(base_ys[:, None] + dx_rel[None, :] * s).astype(np.int32), 0, g_band.shape[0] - 1)
        cols = np.arange(sx.size)[None, :]
        vals_dip = v_dip[yi, cols]
        vals_g = g_band[yi, cols]
        # Crisp rule score: median/high-percentile dip + fraction dark
        dip_mean = vals_dip.mean(axis=1)
        dark_frac = (vals_g < 125.0).mean(axis=1)
        score = dip_mean * 0.045 + dark_frac * 2.2
        # Sharp peaks stand out way more on the TRUE tilt angle -> measure top-percentile energy
        energy = float(np.percentile(score, 98.5) + np.percentile(score, 96.0) * 0.5)
        if energy > best_energy:
            best_energy = energy
            best_slope = float(s)
            best_profile = score
            best_mean_g = vals_g.mean(axis=1)

    # Add alternating pastel background color-transition signal at best_slope!
    yi_best = np.clip(np.rint(base_ys[:, None] + dx_rel[None, :] * best_slope).astype(np.int32), 0, rgb_band.shape[0] - 1)
    cols = np.arange(sx.size)[None, :]
    rgb_warped = rgb_band[yi_best, cols, :]  # (n_y, n_x, 3)
    # 70th percentile RGB per row tracks the bright pastel paper background, ignoring dark text ink!
    bg_rgb = np.percentile(rgb_warped, 72, axis=1)  # (n_y, 3)
    # Smooth above (y-18..y-6) and below (y+6..y+18)
    win_c = 10
    color_diff = np.zeros(n_y, dtype=np.float32)
    for y in range(win_c + 5, n_y - win_c - 5):
        above = bg_rgb[y - win_c - 5 : y - 5].mean(axis=0)
        below = bg_rgb[y + 5 : y + 5 + win_c].mean(axis=0)
        # Chroma shift (R-G and R-B difference catches yellow <-> pink reliably even under lighting bias)
        da = np.array([above[0] - above[1], above[0] - above[2], above[1] - above[2]])
        db = np.array([below[0] - below[1], below[0] - below[2], below[1] - below[2]])
        color_diff[y] = float(np.linalg.norm(da - db))

    color_boost = np.clip(color_diff / 18.0, 0.0, 2.2)
    # Combine thin horizontal line + color flip (smooth rule slightly by 3px)
    rule_smooth = np.convolve(best_profile, np.array([0.25, 0.5, 0.25], dtype=np.float32), mode="same")
    combined = rule_smooth + color_boost * 0.75
    return combined, best_slope, best_mean_g


def find_tilted_table_and_rows(
    arr: np.ndarray,
    gray: np.ndarray,
    text_x0: int,
    text_x1: int,
    photo_x_mid: float,
    expected_rows: int = 5,
) -> tuple[list[tuple[int, int]], float, int, int]:
    """
    Detect all 6 tilted horizontal table rules [y_header_bottom, r1, r2, r3, r4, y_table_bottom]
    across [text_x0, text_x1], then evaluate each divider at `photo_x_mid`.
    """
    h = gray.shape[0]
    x_mid = 0.5 * (text_x0 + text_x1)

    y_hdr_mid, hdr_dy = find_header_bottom(gray, text_x0, text_x1)
    hdr_slope = hdr_dy / max(1.0, float(text_x1 - text_x0))

    # Build combined tilted rule + row-color-flip profile from y_hdr_mid to near page bottom
    search_hi = min(h - 4, int(h * 0.985))
    profile, best_slope, mean_g = build_tilted_row_profile(
        arr, gray, text_x0, text_x1, y_hdr_mid, search_hi, hdr_slope
    )
    n = profile.size

    # Find the TRUE bottom border rule (y5): sits in [0.90h .. 0.98h] (or [y_hdr+0.73h .. 0.98h]),
    # and just BELOW it is bright white paper margin (no dense table rows below).
    b_lo_abs = max(y_hdr_mid + int(h * 0.72), int(h * 0.895))
    b_hi_abs = min(search_hi - 8, int(h * 0.982))
    b_lo = max(0, b_lo_abs - y_hdr_mid)
    b_hi = min(n - 1, b_hi_abs - y_hdr_mid)

    best_bot = int(min(h * 0.945, h - 10)) - y_hdr_mid
    if b_hi > b_lo + 10:
        # Bonus when paper below is brighter than table above, AND penalize faint interior hits
        b_scores = profile[b_lo:b_hi].copy()
        for off in range(b_hi - b_lo):
            idx = b_lo + off
            below_hi = min(n, idx + 28)
            above_lo = max(0, idx - 28)
            if below_hi > idx + 6 and idx > above_lo + 6:
                below_bright = float(mean_g[idx + 5 : below_hi].mean())
                above_bright = float(mean_g[above_lo : idx - 5].mean())
                # True bottom table rule transitions to lighter white margin (footer strip has small text/dots)
                if below_bright > above_bright + 8.0:
                    b_scores[off] += 0.9
                # Mild preference for being near typical bottom (~0.942h) if multiple candidates tie
                y_abs = y_hdr_mid + idx
                if y_abs < h * 0.915:
                    b_scores[off] -= 0.45
        best_bot = b_lo + int(np.argmax(b_scores))

    # Sanity check span: each 5-row table in this book spans ~78%..87% of page height
    if best_bot < int(h * 0.74):
        best_bot = min(n - 1, int(h * 0.942) - y_hdr_mid)

    # Jointly select the 4 interior dividers [r1, r2, r3, r4] via dynamic programming
    # with strong uniform-spacing regularization so no row can steal pixels from a neighbor!
    span = float(best_bot)
    step = span / float(expected_rows)
    tol = max(14, int(round(step * 0.11)))  # tight ±11% around equal row height (~±28px)

    cands: list[list[int]] = [[0]]
    for i in range(1, expected_rows):
        exp_y = int(round(i * step))
        lo = max(1, exp_y - tol)
        hi = min(best_bot - 1, exp_y + tol)
        cands.append(list(range(lo, hi + 1)))
    cands.append([best_bot])

    # DP maximizing sum(profile[y]) - spacing_penalty
    dp: list[dict[int, float]] = [{0: 0.0}]
    back: list[dict[int, int]] = [{}]
    for i in range(1, expected_rows + 1):
        cur_dp: dict[int, float] = {}
        cur_back: dict[int, int] = {}
        prev_dp = dp[i - 1]
        for y in cands[i]:
            p_val = float(profile[y]) if i < expected_rows else 0.0
            # Expected absolute position penalty (mild) + step deviation penalty (strong)
            exp_pos = i * step
            pos_pen = ((y - exp_pos) / step) ** 2 * 4.5
            best_sc = -1e9
            best_prev = 0
            for py, prev_sc in prev_dp.items():
                d = y - py
                if d < step * 0.80 or d > step * 1.20:
                    continue
                step_pen = ((d - step) / step) ** 2 * 18.0
                sc = prev_sc + p_val - pos_pen - step_pen
                if sc > best_sc:
                    best_sc = sc
                    best_prev = py
            if best_sc > -1e8:
                cur_dp[y] = best_sc
                cur_back[y] = best_prev
        if not cur_dp:
            # Fallback to uniform positions if constraint was impossible
            exp_y = int(round(i * step))
            py_fallback = next(iter(prev_dp.keys()))
            cur_dp[exp_y] = prev_dp[py_fallback]
            cur_back[exp_y] = py_fallback
        dp.append(cur_dp)
        back.append(cur_back)

    cuts_rel = [best_bot]
    cur = best_bot
    for i in range(expected_rows, 0, -1):
        cur = back[i][cur]
        cuts_rel.append(cur)
    cuts_rel.reverse()

    # Translate divider y-coordinates from text-column center `x_mid` to `photo_x_mid`!
    dx_to_photo = photo_x_mid - x_mid
    y_shift = int(round(dx_to_photo * best_slope))
    cuts_at_photo = [max(0, min(h - 1, y_hdr_mid + yr + y_shift)) for yr in cuts_rel]

    row_bounds = [(cuts_at_photo[i], cuts_at_photo[i + 1]) for i in range(expected_rows)]
    return row_bounds, best_slope, cuts_at_photo[0], cuts_at_photo[-1]


def find_photo_column_curve(
    gray: np.ndarray,
    y_top: int,
    y_bottom: int,
    side: str,
) -> tuple[list[tuple[int, int]], tuple[float, float]]:
    """
    Find exact (lx, rx) for each of the 5 rows using:
      1. Global triplet sweep: [sr_left (-0.122w), photo_left (-0.100w), photo_right (0)]
         across realistic slopes, immune to single margins, thumbs, and diagonal edges.
      2. Per-row local refinement + smooth quadratic fit across the 5 rows to follow
         open-book page curvature (e.g., p22 left bows +33px in the middle).
    Returns (per_row_x_bounds[5], (rx_top, r_dx)).
    """
    h, w = gray.shape
    span_y = max(1, y_bottom - y_top)
    dip = horiz_dark_dip(gray, win=15)

    off_pl = int(round(w * 0.100))  # ~200px on 2000px scan
    off_sr = int(round(w * 0.122))  # ~244px on 2000px scan

    if side == "left":
        r_lo, r_hi = int(w * 0.088), int(w * 0.215)
    else:
        r_lo, r_hi = int(w * 0.560), int(w * 0.690)

    sample_ys = np.linspace(y_top + 12, y_bottom - 12, 160).astype(np.int32)
    t = (sample_ys - y_top) / float(span_y)
    d_samp = dip[sample_ys, :]
    row_idx = np.arange(sample_ys.size)[:, None]

    xs_base = np.arange(r_lo, r_hi, dtype=np.float32)
    slopes = np.linspace(-48, 58, 54, dtype=np.float32)

    def line_score(x_arr: np.ndarray) -> np.ndarray:
        xi = np.rint(x_arr).astype(np.int32)
        valid = (xi >= 2) & (xi < w - 2)
        xi_c = np.clip(xi, 0, w - 1)
        # Max across 3px horizontal window tolerates slight scan bow during initial lock
        vals = np.maximum(
            np.maximum(d_samp[row_idx, np.clip(xi_c - 1, 0, w - 1)], d_samp[row_idx, xi_c]),
            d_samp[row_idx, np.clip(xi_c + 1, 0, w - 1)],
        ) * valid
        return vals.mean(axis=0) * 0.65 + (vals > 12.0).mean(axis=0) * 32.0

    best_score = -1.0
    best_rx = float(xs_base[len(xs_base) // 2])
    best_dx = 0.0

    for dx in slopes:
        xr = xs_base[None, :] + t[:, None] * dx
        s_r = line_score(xr)
        s_l = line_score(xr - off_pl)
        s_sr = line_score(xr - off_sr)
        # Require BOTH photo_right AND photo_left to be strong; sr_left is bonus (may be cropped on p46)
        # Stronger slope penalty prevents spurious ±48° diagonals on gently bowed left pages (p22, p33)
        total = s_r + 0.85 * s_l + 0.45 * s_sr - 0.14 * abs(float(dx))
        idx = int(np.argmax(total))
        if float(total[idx]) > best_score:
            best_score = float(total[idx])
            best_rx = float(xs_base[idx])
            best_dx = float(dx)

    # Fallback if somehow very weak
    if best_score < 28.0:
        if side == "left":
            best_rx, best_dx = w * 0.165, 0.0
        else:
            best_rx, best_dx = w * 0.635, 0.0

    # Per-row local refinement using the PAIRED (photo_left, photo_right) dark-line score
    # + smooth quadratic curve fit across the 5 rows (follows book-spine bow cleanly on p22, p33
    # without drifting onto text columns or thumb edges!)
    row_step = span_y / 5.0
    row_ts: list[float] = []
    row_rxs: list[float] = []
    row_ws: list[float] = []

    for i in range(5):
        ry0 = int(round(y_top + i * row_step + 14))
        ry1 = int(round(y_top + (i + 1) * row_step - 14))
        ry0 = max(0, min(h - 20, ry0))
        ry1 = max(ry0 + 20, min(h, ry1))
        t_mid = (0.5 * (ry0 + ry1) - y_top) / float(span_y)
        pred_rx = best_rx + t_mid * best_dx

        # Search ±52px around predicted right border using BOTH rx and lx=rx-off_pl
        lo = max(40, int(round(pred_rx - 52)))
        hi = min(w - 4, int(round(pred_rx + 52)))
        row_dip = dip[ry0:ry1, :].mean(axis=0)
        row_dip_sm = np.convolve(row_dip, np.array([0.2, 0.6, 0.2], dtype=np.float32), mode="same")

        xs_loc = np.arange(lo, hi, dtype=np.int32)
        sc_r = row_dip_sm[xs_loc]
        # Paired photo_left score (if inside image bounds)
        lx_loc = xs_loc - off_pl
        lx_valid = (lx_loc >= 2) & (lx_loc < w - 2)
        sc_l = np.where(lx_valid, row_dip_sm[np.clip(lx_loc, 0, w - 1)], sc_r * 0.6)
        # Also tiny bonus for sr_left if inside bounds
        sr_loc = xs_loc - off_sr
        sr_valid = (sr_loc >= 2) & (sr_loc < w - 2)
        sc_sr = np.where(sr_valid, row_dip_sm[np.clip(sr_loc, 0, w - 1)], 0.0)

        pair_sc = sc_r + 0.85 * sc_l + 0.25 * sc_sr
        prior = np.exp(-0.5 * ((xs_loc.astype(np.float32) - pred_rx) / 38.0) ** 2) * 10.0
        best_i = int(np.argmax(pair_sc + prior))
        rx_loc = float(xs_loc[best_i])
        conf = float(pair_sc[best_i])

        row_ts.append(t_mid)
        row_rxs.append(rx_loc)
        row_ws.append(max(0.2, min(3.0, conf / 22.0)))

    # Fit smooth quadratic curve rx(t) = a*t^2 + b*t + c if curvature is plausible
    ts = np.array(row_ts, dtype=np.float64)
    rxs = np.array(row_rxs, dtype=np.float64)
    ws = np.array(row_ws, dtype=np.float64)
    try:
        lin_coeffs = np.polyfit(ts, rxs, 1, w=ws)
        lin_pred = np.polyval(lin_coeffs, ts)
        quad_coeffs = np.polyfit(ts, rxs, 2, w=ws)
        quad_pred = np.polyval(quad_coeffs, ts)
        # Only use quadratic curve if curvature |a| is gentle (<= 160px bow factor ≈ 40px mid-bow)
        if abs(quad_coeffs[0]) <= 180.0 and np.max(np.abs(quad_pred - lin_pred)) >= 6.0:
            fitted_rxs = quad_pred
        else:
            fitted_rxs = lin_pred
    except Exception:
        fitted_rxs = np.array([best_rx + t_m * best_dx for t_m in row_ts], dtype=np.float64)

    per_row: list[tuple[int, int]] = []
    for i in range(5):
        ry0 = int(round(y_top + i * row_step + 14))
        ry1 = int(round(y_top + (i + 1) * row_step - 14))
        ry0 = max(0, min(h - 20, ry0))
        ry1 = max(ry0 + 20, min(h, ry1))

        rx_f = float(fitted_rxs[i])
        # Snap rx slightly (±10px) to exact dark line inside this row
        r0 = max(40, int(round(rx_f - 10)))
        r1 = min(w - 2, int(round(rx_f + 10)))
        if r1 > r0:
            rx_snap = r0 + int(np.argmax(dip[ry0:ry1, r0:r1].mean(axis=0)))
        else:
            rx_snap = int(round(rx_f))

        # Snap lx strictly within [rx_snap - 0.107w .. rx_snap - 0.091w] (~182..214px on 2000px)
        l0 = max(0, rx_snap - int(round(w * 0.107)))
        l1 = max(l0 + 4, rx_snap - int(round(w * 0.091)))
        if l1 < w and l1 > l0:
            l_prof = dip[ry0:ry1, l0:l1].mean(axis=0)
            if float(l_prof.max()) >= 12.0:
                lx_snap = l0 + int(np.argmax(l_prof))
            else:
                lx_snap = max(0, rx_snap - off_pl)
        else:
            lx_snap = max(0, rx_snap - off_pl)

        # Keep width sane
        if rx_snap - lx_snap < int(w * 0.088) or rx_snap - lx_snap > int(w * 0.112):
            lx_snap = max(0, rx_snap - off_pl)
        per_row.append((int(lx_snap), int(rx_snap)))

    return per_row, (best_rx, best_dx)


def _find_tilted_rule_in_crop(
    gray: np.ndarray,
    side: str,
) -> tuple[float, float, float, float] | None:
    """
    Detect a razor-sharp tilted vertical printed column divider rule inside a crop.
    `side='right'` scans [0.60w .. 0.98w] requiring bright pastel paper to the right.
    `side='left'` scans [0.02w .. 0.32w] requiring bright pastel paper to the left.
    Returns (x_top, dx, mean_dip, coverage) or None.
    """
    h, w = gray.shape
    if h < 140 or w < 120:
        return None

    dip = horiz_dark_dip(gray, win=11)
    y0, y1 = int(h * 0.08), int(h * 0.92)
    ys = np.arange(y0, y1, dtype=np.int32)
    t = (ys - y0) / float(max(1, y1 - y0))

    if side == "right":
        xs = np.arange(int(w * 0.60), int(w * 0.98), dtype=np.float32)
    else:
        xs = np.arange(int(w * 0.02), int(w * 0.32), dtype=np.float32)
    if xs.size < 4:
        return None

    slopes = np.linspace(-28.0, 28.0, 29, dtype=np.float32)
    best: tuple[float, float, float, float] | None = None
    best_sc = 0.0

    for dx in slopes:
        xi = np.clip(np.rint(xs[None, :] + t[:, None] * dx).astype(np.int32), 0, w - 1)
        vals = dip[ys[:, None], xi]
        means = vals.mean(axis=0)
        covs = (vals > 12.0).mean(axis=0)
        # Filter plausible crisp grid lines
        ok = np.where((covs >= 0.72) & (means >= 22.0))[0]
        if ok.size == 0:
            continue
        idx = int(ok[np.argmax(means[ok])])
        sc = float(means[idx])
        if sc <= best_sc:
            continue
        x_base = float(xs[idx])
        line_xi = np.clip(np.rint(x_base + t * float(dx)).astype(np.int32), 0, w - 1)
        # Verify bright pastel paper strip sits immediately outside the photo column
        if side == "right":
            if (w - int(line_xi.max())) < 5:
                continue
            p_xi = np.clip(line_xi + 4, 0, w - 1)
        else:
            if int(line_xi.min()) < 5:
                continue
            p_xi = np.clip(line_xi - 4, 0, w - 1)
        paper_p75 = float(np.percentile(gray[ys, p_xi], 75))
        if paper_p75 > 170.0:
            best_sc = sc
            best = (x_base, float(dx), sc, float(covs[idx]))
    return best


def recenter_and_refine_crop(
    page_arr: np.ndarray,
    ry0: int,
    ry1: int,
    px0: int,
    px1: int,
) -> tuple[np.ndarray, bool, str]:
    """
    If a curved/bowed page shifted the crop slightly into the adjacent text column
    or Sr.No. strip, find the tilted vertical grid rule, RE-CENTER the full-width
    photo box onto the true photo borders on the page image, then trim cleanly.
    """
    _, page_w, _ = page_arr.shape
    expected_pw = int(round(page_w * 0.098))  # ~196px on 2000px scan
    raw = page_arr[ry0:ry1, px0:px1]
    raw_gray = to_gray(raw)

    # Check if the right-side column divider rule wandered inside the crop
    r_rule = _find_tilted_rule_in_crop(raw_gray, "right")
    if r_rule is not None:
        rx_top, r_dx, _, _ = r_rule
        # True right edge of photo at middle of row (take min of top/mid/bot minus 2px so zero text survives)
        x_mid_rule = px0 + int(round(rx_top + 0.5 * r_dx))
        x_safe_right = px0 + int(round(min(rx_top, rx_top + r_dx))) - 2
        # Shift box left so full candidate portrait is captured cleanly!
        new_px1 = x_safe_right
        new_px0 = max(0, x_mid_rule - expected_pw + 4)
        if new_px1 - new_px0 >= 145:
            raw = page_arr[ry0:ry1, new_px0:new_px1]
            px0, px1 = new_px0, new_px1
            raw_gray = to_gray(raw)

    # Check if the left-side Sr.No. divider rule wandered inside the crop
    l_rule = _find_tilted_rule_in_crop(raw_gray, "left")
    if l_rule is not None:
        lx_top, l_dx, _, _ = l_rule
        x_safe_left = px0 + int(round(max(lx_top, lx_top + l_dx))) + 2
        new_px0 = x_safe_left
        # Keep existing right edge so we never accidentally widen into the adjacent Marathi text column!
        new_px1 = px1
        if new_px1 - new_px0 >= 135:
            raw = page_arr[ry0:ry1, new_px0:new_px1]

    return refine_photo_crop(raw)


def refine_photo_crop(crop_arr: np.ndarray) -> tuple[np.ndarray, bool, str]:
    """Trim printed black grid borders and outer white margin."""
    h, w, _ = crop_arr.shape
    gray = to_gray(crop_arr)

    pad_x = max(4, int(w * 0.040))
    pad_y = max(4, int(h * 0.025))
    inner = crop_arr[pad_y : h - pad_y, pad_x : w - pad_x]

    if inner.size == 0 or inner.shape[0] < 60 or inner.shape[1] < 50:
        return crop_arr, True, "tiny"

    trimmed = inner
    tg_pre = to_gray(trimmed)

    # Trim ultra-white outer paper margin up to 10%
    ih, iw = tg_pre.shape
    non_white = tg_pre < 228
    xs = np.where(non_white.mean(axis=0) > 0.08)[0]
    ys = np.where(non_white.mean(axis=1) > 0.08)[0]
    if xs.size >= iw * 0.4 and ys.size >= ih * 0.4:
        x_lo = min(int(xs[0]), int(iw * 0.10))
        x_hi = max(int(xs[-1]) + 1, int(iw * 0.90))
        y_lo = min(int(ys[0]), int(ih * 0.09))
        y_hi = max(int(ys[-1]) + 1, int(ih * 0.91))
        trimmed = trimmed[y_lo:y_hi, x_lo:x_hi]

    # Trim at most 10px of thin dark printed horizontal rule or outer white paper at exact top/bottom edges
    tg = to_gray(trimmed)
    for _ in range(10):
        if tg.shape[0] > 180 and (tg[0, :].mean() < 105.0 or tg[0, :].mean() > 238.0):
            trimmed = trimmed[1:, :]
            tg = tg[1:, :]
        else:
            break
    for _ in range(10):
        if tg.shape[0] > 180 and (tg[-1, :].mean() < 105.0 or tg[-1, :].mean() > 238.0):
            trimmed = trimmed[:-1, :]
            tg = tg[:-1, :]
        else:
            break

    std = float(tg.std())
    mean = float(tg.mean())
    if std < 18.0 and mean > 195.0:
        return trimmed, True, "blank"
    if std < 13.0:
        return trimmed, True, "flat"
    if mean < 28.0:
        return trimmed, True, "dark"
    th, tw = tg.shape
    if tw < 120 or th < 185 or th > 285:
        return trimmed, True, f"dims:{tw}x{th}"
    return trimmed, False, ""


def write_review_html(items: list[dict]) -> Path:
    flagged = [it for it in items if it["suspicious"]]
    cards_html = []
    for it in sorted(items, key=lambda x: (not x["suspicious"], x["pageNo"], x["category"], x["srNo"])):
        dup_badge = '<span class="badge dup">DUP</span>' if it["isDuplicate"] else ""
        warn_badge = (
            f'<span class="badge warn">{html.escape(it["reason"] or "CHECK").upper()}</span>'
            if it["suspicious"]
            else ""
        )
        cls = "card suspicious" if it["suspicious"] else ("card dup" if it["isDuplicate"] else "card")
        cards_html.append(
            f"""
            <div class="{cls}">
              <img src="{html.escape(it['relPath'])}" loading="lazy" alt="{it['srNo']}" />
              <div class="meta">
                <div class="top">
                  <span class="badge {it['category']}">{it['category'].upper()} #{it['srNo']}</span>
                  <span class="pg">p{it['pageNo']}</span>
                  {dup_badge}{warn_badge}
                </div>
                <div class="name">{html.escape(it['nameMr'])}</div>
                <div class="dims">{it['width']}×{it['height']}</div>
              </div>
            </div>
            """
        )

    out_path = OUT_DIR / "review.html"
    out_path.write_text(
        f"""<!doctype html>
<html lang="mr">
<head>
  <meta charset="utf-8" />
  <title>Soyarik Photo Extraction Review ({len(items)} crops)</title>
  <style>
    body {{ font-family: system-ui, "Noto Sans Devanagari", sans-serif; margin: 20px; background: #fafbfb; color: #0d0c22; }}
    header {{ display: flex; flex-wrap: wrap; gap: 12px; align-items: baseline; margin-bottom: 18px; }}
    h1 {{ margin: 0; font-size: 22px; }}
    .stats {{ font-size: 13px; color: #59636c; }}
    .grid {{ display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; }}
    .card {{ background: #fff; border: 1px solid #e7e7e9; border-radius: 12px; overflow: hidden; }}
    .card.suspicious {{ border: 2px solid #ea4c89; background: #fff5f8; }}
    .card.dup {{ opacity: 0.65; border-style: dashed; }}
    .card img {{ width: 100%; aspect-ratio: 3/4; object-fit: cover; display: block; background: #f2f2f5; }}
    .meta {{ padding: 8px; font-size: 11px; }}
    .top {{ display: flex; flex-wrap: wrap; gap: 4px; align-items: center; margin-bottom: 4px; }}
    .badge {{ border-radius: 999px; padding: 1px 6px; font-weight: 700; font-size: 10px; }}
    .badge.bride {{ background: #fcb7c7; color: #0d0c22; }}
    .badge.groom {{ background: #9ed3dc; color: #0d0c22; }}
    .badge.dup {{ background: #f7ffe0; color: #0d0c22; border: 1px solid #ddd; }}
    .badge.warn {{ background: #ea4c89; color: #fff; }}
    .pg {{ color: #6e6d7a; font-weight: 600; }}
    .name {{ font-weight: 700; line-height: 1.3; }}
    .dims {{ color: #6e6d7a; font-size: 10px; margin-top: 2px; }}
  </style>
</head>
<body>
  <header>
    <h1>Soyarik Photo Review</h1>
    <span class="stats">Total: <b>{len(items)}</b> · Flagged: <b>{len(flagged)}</b> · Verify each photo matches its name &amp; Sr. No.</span>
  </header>
  <div class="grid">
    {''.join(cards_html)}
  </div>
</body>
</html>
""",
        encoding="utf-8",
    )
    return out_path


def main() -> None:
    if not PAGE_MAP_PATH.exists():
        raise SystemExit(f"Missing {PAGE_MAP_PATH}")

    entries = json.loads(PAGE_MAP_PATH.read_text(encoding="utf-8"))
    by_page: dict[int, list[dict]] = defaultdict(list)
    for row in entries:
        by_page[int(row["pageNo"])].append(row)

    (OUT_DIR / "bride").mkdir(parents=True, exist_ok=True)
    (OUT_DIR / "groom").mkdir(parents=True, exist_ok=True)

    review_items: list[dict] = []
    flagged_items: list[str] = []

    for page_no in sorted(by_page.keys()):
        page_rows = sorted(by_page[page_no], key=lambda r: int(r["srNo"]))
        img_path = RAW_PAGES_DIR / f"p-{page_no - 1:03d}.jpg"
        if not img_path.exists():
            print(f"[WARN] Missing raw page image: {img_path}")
            continue

        arr = np.array(Image.open(img_path).convert("RGB"))
        gray = to_gray(arr)
        h, w = gray.shape

        halves = [
            ("left", page_rows[:5], int(w * 0.19), int(w * 0.48)),
            ("right", page_rows[5:10], int(w * 0.65), int(w * 0.94)),
        ]

        for side, rows, text_x0, text_x1 in halves:
            if not rows:
                continue

            # Initial header/bottom estimate to guide the vertical triplet search
            y_hdr_est, _ = find_header_bottom(gray, text_x0, text_x1)
            y_bot_est = int(h * 0.945)

            per_row_x, _ = find_photo_column_curve(gray, y_hdr_est, y_bot_est, side)
            photo_x_mid = float(np.mean([(a + b) * 0.5 for a, b in per_row_x]))

            row_bounds, _, y_top_p, y_bot_p = find_tilted_table_and_rows(
                arr, gray, text_x0, text_x1, photo_x_mid, expected_rows=5
            )

            # Re-run per-row column refinement with the EXACT detected y_top/y_bottom
            per_row_x, _ = find_photo_column_curve(gray, y_top_p, y_bot_p, side)

            for idx, rec in enumerate(rows):
                if idx >= len(row_bounds):
                    break
                ry0, ry1 = row_bounds[idx]
                px0, px1 = per_row_x[idx]

                trimmed, suspicious, reason = recenter_and_refine_crop(arr, ry0, ry1, px0, px1)

                category = str(rec["category"])
                sr_no = int(rec["srNo"])
                if suspicious:
                    flagged_items.append(f"p{page_no} {category}#{sr_no} ({reason})")

                rel_path = f"{category}/{sr_no:03d}.jpg"
                out_file = OUT_DIR / rel_path
                crop_img = Image.fromarray(trimmed)
                if crop_img.width > 640:
                    ratio = 640 / crop_img.width
                    crop_img = crop_img.resize((640, int(crop_img.height * ratio)), Image.Resampling.LANCZOS)
                crop_img.save(out_file, format="JPEG", quality=88, optimize=True)

                dup_flag = rec.get("duplicateFlag") or ""
                is_duplicate = dup_flag.lower().startswith("duplicate")

                review_items.append(
                    {
                        "category": category,
                        "srNo": sr_no,
                        "pageNo": page_no,
                        "side": side,
                        "nameMr": rec.get("nameMr", ""),
                        "isDuplicate": is_duplicate,
                        "suspicious": suspicious,
                        "reason": reason,
                        "relPath": rel_path,
                        "width": crop_img.width,
                        "height": crop_img.height,
                    }
                )

    review_path = write_review_html(review_items)
    manifest_path = OUT_DIR / "manifest.json"
    manifest_path.write_text(json.dumps(review_items, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"Extracted {len(review_items)} candidate photos.")
    print(f"Flagged as suspicious: {len(flagged_items)}")
    if flagged_items:
        print("Flagged:", flagged_items[:30])
    print(f"Review sheet: {review_path}")


if __name__ == "__main__":
    main()
