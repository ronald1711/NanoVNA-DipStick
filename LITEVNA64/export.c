/* DipStick for the LiteVNA 64: a sweep as Touchstone and CSV text (see export.h). GPL v3 or later. */
#include <math.h>
#include "export.h"

typedef struct { char b[160]; int n; } line_t;

static void ch(line_t *l, char c) { if (l->n < (int)sizeof l->b) l->b[l->n++] = c; }
static void str(line_t *l, const char *s) { while (*s) ch(l, *s++); }
static void uns(line_t *l, uint64_t v)
{
    char d[20]; int k = 0;
    do { d[k++] = (char)('0' + v % 10); v /= 10; } while (v);
    while (k) ch(l, d[--k]);
}
/* v with `dec` digits (at most 8) after a decimal point; held to +-lim, and lim for what is not a number.
   No printf: the C library built in here leaves %f out. */
static void num(line_t *l, float v, int dec, float lim)
{
    if (!(v <= lim)) v = lim;
    if (v < -lim) v = -lim;
    uint32_t p = 1;
    for (int i = 0; i < dec; i++) p *= 10;
    uint64_t u = (uint64_t)((double)fabsf(v) * p + 0.5);
    if (v < 0 && u) ch(l, '-');
    uns(l, u / p);
    if (!dec) return;
    ch(l, '.');
    for (uint32_t r = (uint32_t)(u % p), q = p / 10; q; q /= 10) ch(l, (char)('0' + r / q % 10));
}
static int out(exp_write_fn w, void *ctx, line_t *l)
{
    str(l, "\r\n");
    int ok = l->n < (int)sizeof l->b && w(ctx, l->b, (uint32_t)l->n);   /* a line that did not fit is an error, never cut short */
    l->n = 0;
    return ok;
}

int exp_s1p(exp_write_fn w, void *ctx, const exp_sweep_t *s)
{
    line_t l = {.n = 0};
    str(&l, "! DipStick LiteVNA 64 "); str(&l, s->version);
    if (!out(w, ctx, &l)) return 0;
    str(&l, s->cal ? "! S11, calibrated at PORT 1" : "! S11, NOT CALIBRATED");
    if (!out(w, ctx, &l)) return 0;
    if (s->when) {
        str(&l, "! Measured "); str(&l, s->when);
        if (!out(w, ctx, &l)) return 0;
    }
    if (s->cal && s->set) {
        str(&l, "! Calibration set: "); str(&l, s->set);
        if (!out(w, ctx, &l)) return 0;
    }
    if (s->unread) {
        str(&l, "! WARNING: "); uns(&l, s->unread); str(&l, " points were not read and repeat the point before them");
        if (!out(w, ctx, &l)) return 0;
    }
    str(&l, "# Hz S RI R 50");
    if (!out(w, ctx, &l)) return 0;
    for (int i = 0; i < s->n; i++) {
        uns(&l, s->freq(i));
        for (int k = 0; k < 2; k++) { ch(&l, ' '); num(&l, s->s11[i][k], 8, 99.0f); }
        if (!out(w, ctx, &l)) return 0;
    }
    return 1;
}

int exp_csv(exp_write_fn w, void *ctx, const exp_sweep_t *s)
{
    line_t l = {.n = 0};
    str(&l, "frequency_hz,s11_re,s11_im,swr_"); uns(&l, (uint64_t)(s->z0 + 0.5f));
    str(&l, "ohm,return_loss_db,r_ohm,x_ohm,calibrated");
    if (s->s21) str(&l, s->thru ? ",s21_db" : ",s21_db_uncalibrated");
    if (!out(w, ctx, &l)) return 0;
    for (int i = 0; i < s->n; i++) {
        float a = s->s11[i][0], b = s->s11[i][1];
        float d = (1 - a) * (1 - a) + b * b;                       /* Z = 50 (1 + S11) / (1 - S11) */
        float r = d > 0 ? 50 * (1 - a * a - b * b) / d : INFINITY, x = d > 0 ? 100 * b / d : 0;
        float g = d > 0 ? sqrtf(((r - s->z0) * (r - s->z0) + x * x) / ((r + s->z0) * (r + s->z0) + x * x)) : 1;
        float m = a * a + b * b;
        uns(&l, s->freq(i));
        ch(&l, ','); num(&l, a, 8, 99.0f);
        ch(&l, ','); num(&l, b, 8, 99.0f);
        ch(&l, ','); num(&l, g < 1 ? (1 + g) / (1 - g) : INFINITY, 3, 999.0f);
        ch(&l, ','); num(&l, m > 1e-12f ? -10 * log10f(m) : 120.0f, 2, 120.0f);
        ch(&l, ','); num(&l, r, 2, 99999.0f);
        ch(&l, ','); num(&l, x, 2, 99999.0f);
        str(&l, s->cal ? ",1" : ",0");
        if (s->s21) {
            float t = s->s21[i][0] * s->s21[i][0] + s->s21[i][1] * s->s21[i][1];
            ch(&l, ','); num(&l, t > 1e-12f ? 10 * log10f(t) : -120.0f, 2, 120.0f);
        }
        if (!out(w, ctx, &l)) return 0;
    }
    return 1;
}
