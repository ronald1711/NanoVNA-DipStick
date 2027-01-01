/*
 * DipStick for the LiteVNA 64: does this unit have a clock that runs while it is off? (console: clock)
 * A test, nothing in DipStick uses the clock yet. The chip's RTC needs a 32.768 kHz crystal (PC14, PC15)
 * and a supply that stays when the unit is switched off; neither is known for this board. Nothing here
 * is touched until the command is typed.
 * Registers: Artery's AT32F403A/407 headers (crm, pwc, bpr, rtc).
 * GPL v3 or later, like DipStick and AetherVNA.
 */
#include "aether/hw.h"
#include "board.h"

#define BPDC      REG(CRM + 0x20)        /* LEXTEN 0, LEXTSTBL 1, RTCSEL 9:8, RTCEN 15 */
#define PWC_CTRL  REG(0x40007000)        /* BPWEN 8 */
#define BPR_DT1   REG(0x40006C04)
#define RTC_CTRLL REG(0x40002804)        /* UPDF 3, CFGEN 4, CFGF 5 (1 = the last write is done) */
#define RTC_DIVH  REG(0x40002808)
#define RTC_DIVL  REG(0x4000280C)
#define RTC_CNTH  REG(0x40002818)
#define RTC_CNTL  REG(0x4000281C)
#define MARK      0xD15Cu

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
static uint32_t rtc_count(void)
{
    uint32_t h, l;
    do { h = RTC_CNTH & 0xFFFF; l = RTC_CNTL & 0xFFFF; } while (h != (RTC_CNTH & 0xFFFF));
    return h << 16 | l;
}

static int word(const char **p, const char *w)
{
    const char *s = *p;
    while (*w && *s == *w) s++, w++;
    if (*w || (*s && *s != ' ')) return 0;
    while (*s == ' ') s++;
    *p = s;
    return 1;
}

void rtc_command(const char *a)
{
    while (*a == ' ') a++;
    CRM_APB1EN |= 3u << 27;              /* BPR and PWC */
    PWC_CTRL |= 1u << 8;
    uint32_t src = BPDC >> 8 & 3;
    if (word(&a, "start")) {
        if (src > 1) { con_puts("error: another firmware set a different clock source; left alone\r\n"); return; }
        BPDC |= 1;
        BPR_DT1 = MARK;
        con_puts("crystal switched on, mark written; type clock after a few seconds\r\n");
        return;
    }
    if (word(&a, "stop")) {
        if (BPDC & 1u << 15) { con_puts("the clock is running and stays on\r\n"); return; }
        BPDC &= ~1u; BPR_DT1 = 0;
        con_puts("crystal switched off\r\n");
        return;
    }
    if ((BPDC & 3) == 3 && !(BPDC & 1u << 15) && src <= 1) {      /* the crystal runs: seconds from here on */
        BPDC |= 1u << 8; BPDC |= 1u << 15;
        if (!rtc_write(&RTC_DIVH, &RTC_DIVL, 32767)) con_puts("error: the clock does not take its divider\r\n");
    }
    if (word(&a, "set")) {
        uint32_t v = 0;
        int n = 0;
        for (; *a >= '0' && *a <= '9'; a++, n++) v = v * 10 + (uint32_t)(*a - '0');
        if (!n || n > 10 || *a) { con_puts("error: clock set <seconds since 1970>\r\n"); return; }
        if (!(BPDC & 1u << 15) || !rtc_write(&RTC_CNTH, &RTC_CNTL, v)) { con_puts("error: no clock running\r\n"); return; }
    } else if (*a) { con_puts("error: clock, clock start, clock set <seconds>, clock stop\r\n"); return; }
    uint32_t b = BPDC;
    con_puts("crystal "); con_puts(!(b & 1) ? "off" : b & 2 ? "running" : "on, not running");
    con_puts(", mark "); con_puts((BPR_DT1 & 0xFFFF) == MARK ? "kept" : "none");
    con_puts(", seconds ");
    if (b & 1u << 15) {
        RTC_CTRLL &= ~(1u << 3);                                  /* fresh values after a restart */
        if (wait_bit(1u << 3)) con_udec(rtc_count()); else con_puts("no answer");
    } else con_puts("none");
    con_puts(", bpdc "); con_hex(b, 8); con_puts("\r\n");
}
