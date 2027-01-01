/*
 * DipStick for the LiteVNA 64: the chip's clock (RTC). It has its own 32.768 kHz crystal on this board and runs
 * on while the unit is off: seen on a unit with HW 64-0.3.1, where the stock firmware had left it running.
 * It is used only after it was set here (the mark): what another firmware keeps in it is not our time.
 * Registers: Artery's AT32F403A/407 headers (crm, pwc, bpr, rtc).
 * GPL v3 or later, like DipStick and AetherVNA.
 */
#include "aether/hw.h"
#include "board.h"
#include "datetime.h"

#define BPDC      REG(CRM + 0x20)        /* LEXTEN 0, LEXTSTBL 1, RTCSEL 9:8, RTCEN 15 */
#define PWC_CTRL  REG(0x40007000)        /* BPWEN 8 */
#define BPR_DT1   REG(0x40006C04)
#define RTC_CTRLL REG(0x40002804)        /* UPDF 3, CFGEN 4, CFGF 5 (1 = the last write is done) */
#define RTC_DIVH  REG(0x40002808)
#define RTC_DIVL  REG(0x4000280C)
#define RTC_CNTH  REG(0x40002818)
#define RTC_CNTL  REG(0x4000281C)
#define MARK      0xD15Du                /* set, as the time on the wall (the test in sd5 used 0xD15C) */
#define RUNS      (1u << 15 | 1u << 8 | 3u)
#define RUNS_MASK (1u << 15 | 3u << 8 | 3u)

static int wait_bit(uint32_t bit)        /* at most 50 ms: without its clock the RTC never answers */
{
    for (int i = 0; i < 5000; i++) { if (RTC_CTRLL & bit) return 1; delay_us(10); }
    return 0;
}
static int rtc_write(volatile uint32_t *hi, volatile uint32_t *lo, uint32_t v)
{
    if (!wait_bit(1u << 5)) return 0;
    RTC_CTRLL = 0x3F;
    *hi = v >> 16; *lo = v & 0xFFFF;
    RTC_CTRLL = 0x0F;
    return wait_bit(1u << 5);
}
static int rtc_open(void)                /* 1 = it runs from its crystal, and its registers can be read */
{
    static uint8_t fresh;
    CRM_APB1EN |= 3u << 27;              /* BPR and PWC */
    PWC_CTRL |= 1u << 8;
    if ((BPDC & RUNS_MASK) != RUNS) return 0;
    if (!fresh) {                        /* after a restart the registers are old until the next tick */
        RTC_CTRLL &= ~(1u << 3);
        if (!wait_bit(1u << 3)) return 0;
        fresh = 1;
    }
    return 1;
}
static uint32_t rtc_count(void)
{
    uint32_t h, l;
    do { h = RTC_CNTH & 0xFFFF; l = RTC_CNTL & 0xFFFF; } while (h != (RTC_CNTH & 0xFFFF));
    return h << 16 | l;
}

uint32_t rtc_now(void)
{
    if (!rtc_open() || (BPR_DT1 & 0xFFFF) != MARK) return 0;
    uint32_t t = rtc_count();
    lv_date_t v = lv_date(t);
    return lv_date_ok(&v) ? t : 0;
}

int rtc_set(uint32_t t)
{
    lv_date_t v = lv_date(t);
    if (!lv_date_ok(&v)) return 0;
    if (!rtc_open()) {                   /* a unit where nothing started it yet */
        if ((BPDC >> 8 & 3) > 1) return 0;                        /* another clock source: only a reset of the whole area changes it */
        BPDC |= 1;
        for (int i = 0; i < 300 && !(BPDC & 2); i++) { delay_us(10000); wdt_feed(); }
        if (!(BPDC & 2)) { BPDC &= ~1u; return 0; }               /* no crystal */
        BPDC |= 1u << 8; BPDC |= 1u << 15;
        if (!rtc_open()) return 0;
    }
    BPR_DT1 = 0;                         /* not ours until all of it worked */
    if (!rtc_write(&RTC_DIVH, &RTC_DIVL, 32767) || !rtc_write(&RTC_CNTH, &RTC_CNTL, t)) return 0;
    BPR_DT1 = MARK;
    uint32_t now = rtc_now();
    return now >= t && now - t <= 2;
}

/* The console's `clock` and `clock set <seconds>` */
void rtc_command(const char *a)
{
    while (*a == ' ') a++;
    if (*a) {
        const char *w = "set ";
        while (*w && *a == *w) a++, w++;
        uint32_t t = 0;
        int n = 0;
        for (; !*w && *a >= '0' && *a <= '9' && n < 10; a++, n++) t = t * 10 + (uint32_t)(*a - '0');
        if (*w || n != 10 || *a) { con_puts("error: clock, or clock set <seconds since 1970, local time>\r\n"); return; }
        if (!rtc_set(t)) { con_puts("error: the clock could not be set\r\n"); return; }
    }
    int runs = rtc_open();
    uint32_t t = rtc_now();
    char b[24];
    if (t) { lv_iso(b, t); con_puts(b); } else con_puts(runs ? "not set" : "no clock running");
    con_puts(", seconds "); con_udec(runs ? rtc_count() : 0);
    con_puts(", bpdc "); con_hex(BPDC, 8); con_puts("\r\n");
}
