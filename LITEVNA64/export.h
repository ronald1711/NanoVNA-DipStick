/*
 * DipStick for the LiteVNA 64: one sweep as text, Touchstone (.S1P) and .CSV.
 * No file system and no hardware in here: the caller gives the numbers and one
 * function that takes the text (shot.c: FatFs; a host test: a buffer).
 * GPL v3 or later, like DipStick.
 */
#ifndef LV_EXPORT_H
#define LV_EXPORT_H
#include <stdint.h>

typedef int (*exp_write_fn)(void *ctx, const char *p, uint32_t n);   /* 1 = written */
typedef struct {
    int n;                            /* points */
    uint64_t (*freq)(int i);          /* Hz */
    const float (*s11)[2];            /* against 50 ohm */
    const float (*s21)[2];            /* PORT 2, or 0: not measured */
    float z0;                         /* what the SWR column is against: 50 or 75 ohm */
    uint8_t cal;                      /* S11 is calibrated */
    uint8_t thru;                     /* S21 is calibrated (the THRU step) */
    uint16_t unread;                  /* points that could not be read and hold the point before them */
    const char *version;
    const char *when;                 /* "2027-01-01 18:14:05", or 0: the clock is not set */
    const char *set;                  /* the name of the calibration set in use (Settings > Cal sets), or 0: not known */
} exp_sweep_t;

int exp_s1p(exp_write_fn w, void *ctx, const exp_sweep_t *s);   /* 1 = every write worked */
int exp_csv(exp_write_fn w, void *ctx, const exp_sweep_t *s);
#endif
