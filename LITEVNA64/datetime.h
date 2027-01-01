/*
 * DipStick for the LiteVNA 64: date and time. A moment is the seconds since 1970-01-01 00:00 on the clock on
 * the wall: the unit knows no time zone and no daylight saving time. No hardware in here (see rtc.c).
 * GPL v3 or later, like DipStick.
 */
#ifndef LV_DATETIME_H
#define LV_DATETIME_H
#include <stdint.h>

#define DT_YEAR_MIN 2026
#define DT_YEAR_MAX 2099
typedef struct { int y, mo, d, h, mi, s; } lv_date_t;

/* rtc.c: the clock that runs on while the unit is off */
uint32_t rtc_now(void);              /* 0: no clock, or it was never set */
int  rtc_set(uint32_t t);            /* 1 = set and running */

static inline int lv_month_days(int y, int mo)
{
    return mo == 2 ? 28 + ((y % 4 == 0 && y % 100 != 0) || y % 400 == 0) : mo == 4 || mo == 6 || mo == 9 || mo == 11 ? 30 : 31;
}
static inline lv_date_t lv_date(uint32_t t)
{
    lv_date_t r = {1970, 1, 1, (int)(t / 3600 % 24), (int)(t / 60 % 60), (int)(t % 60)};
    int days = (int)(t / 86400);
    for (int n; days >= (n = 337 + lv_month_days(r.y, 2)); r.y++) days -= n;
    for (int n; days >= (n = lv_month_days(r.y, r.mo)); r.mo++) days -= n;
    r.d += days;
    return r;
}
static inline uint32_t lv_secs(const lv_date_t *v)
{
    uint32_t days = (uint32_t)v->d - 1;
    for (int y = 1970; y < v->y; y++) days += 337u + (uint32_t)lv_month_days(y, 2);
    for (int m = 1; m < v->mo; m++) days += (uint32_t)lv_month_days(v->y, m);
    return days * 86400u + (uint32_t)v->h * 3600u + (uint32_t)v->mi * 60u + (uint32_t)v->s;
}
static inline int lv_date_ok(const lv_date_t *v)
{
    return v->y >= DT_YEAR_MIN && v->y <= DT_YEAR_MAX && v->mo >= 1 && v->mo <= 12 && v->d >= 1 && v->d <= lv_month_days(v->y, v->mo) &&
           v->h >= 0 && v->h < 24 && v->mi >= 0 && v->mi < 60 && v->s >= 0 && v->s < 60;
}
static inline char *lv_2(char *p, int v) { *p++ = (char)('0' + v / 10 % 10); *p++ = (char)('0' + v % 10); *p = 0; return p; }
/* "2027-01-01 18:14:05", 19 characters and the 0; returns its end */
static inline char *lv_iso(char *p, uint32_t t)
{
    lv_date_t v = lv_date(t);
    p = lv_2(p, v.y / 100); p = lv_2(p, v.y); *p++ = '-'; p = lv_2(p, v.mo); *p++ = '-'; p = lv_2(p, v.d); *p++ = ' ';
    p = lv_2(p, v.h); *p++ = ':'; p = lv_2(p, v.mi); *p++ = ':'; return lv_2(p, v.s);
}
/* The same back: 0 if it is not a date and time in full */
static inline uint32_t lv_iso_read(const char *s, int n)
{
    static const char f[] = "0000-00-00 00:00:00";
    if (n < 19) return 0;
    for (int i = 0; i < 19; i++) if (f[i] == '0' ? s[i] < '0' || s[i] > '9' : s[i] != f[i]) return 0;
#define LV_N(i) ((s[i] - '0') * 10 + s[(i) + 1] - '0')
    lv_date_t v = {LV_N(0) * 100 + LV_N(2), LV_N(5), LV_N(8), LV_N(11), LV_N(14), LV_N(17)};
#undef LV_N
    return lv_date_ok(&v) ? lv_secs(&v) : 0;
}
static inline const char *lv_month(int mo)
{
    static const char n[12][4] = {"Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"};
    return n[mo - 1];
}
/* "1 Jan 2027, 18:14", at most 18 characters and the 0; short: "1 Jan 18:14" */
static inline char *lv_text_date(char *p, uint32_t t, int brief)
{
    lv_date_t v = lv_date(t);
    if (v.d > 9) *p++ = (char)('0' + v.d / 10);
    *p++ = (char)('0' + v.d % 10); *p++ = ' ';
    for (const char *m = lv_month(v.mo); *m; ) *p++ = *m++;
    *p++ = ' ';
    if (!brief) { p = lv_2(p, v.y / 100); p = lv_2(p, v.y); *p++ = ','; *p++ = ' '; }
    p = lv_2(p, v.h); *p++ = ':'; return lv_2(p, v.mi);
}
#endif
