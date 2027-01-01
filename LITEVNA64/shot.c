/*
 * DipStick for the LiteVNA 64: the screen as a BMP file on the microSD card.
 * The screen is drawn again with the panel muted (lcd_capture_sink), and what
 * is drawn goes to SCREENS/SHOTnnnn.BMP through bmp.c. FatFs gets its own
 * work area here: the drawing band (spi_buffer) is busy while the screen is drawn.
 * Blocks for a few seconds; called from DipStick's own loop only.
 * GPL v3 or later, like DipStick and AetherVNA.
 */
#include "aether/hw.h"
#include "board.h"
#include "bmp.h"
#include "export.h"
#include "FatFs/ff.h"

static FATFS sfs;
static FIL   sfil;
static uint16_t next_no = 1;

static int at(void *ctx, uint32_t off, const void *p, uint32_t n)
{
    (void)ctx;
    UINT w = 0;
    if (f_tell(&sfil) != off && f_lseek(&sfil, off) != FR_OK) return 0;
    return f_write(&sfil, p, n, &w) == FR_OK && w == n;
}

/* The file with this ending: 1 there is one, 0 there is not, -1 the card cannot say */
static int taken(char *path, const char *ext)
{
    FILINFO fi;
    for (int i = 0; i < 3; i++) path[17 + i] = ext[i];
    FRESULT r = f_stat(path, &fi);
    return r == FR_OK ? 1 : r == FR_NO_FILE ? 0 : -1;
}

static int text_out(void *ctx, const char *p, uint32_t n)
{
    (void)ctx;
    UINT w = 0;
    return f_write(&sfil, p, n, &w) == FR_OK && w == n;
}

/* The sweep beside the picture shot_save() just wrote, under the same number: SHOT0007.S1P and SHOT0007.CSV. 1 = both saved. */
int shot_data(const char *name, const exp_sweep_t *s)
{
    char path[24] = "SCREENS/";
    int all = 1;
    for (int i = 0; i < 13; i++) path[8 + i] = name[i];
    for (int k = 0; k < 2; k++) {
        const char *ext = k ? "CSV" : "S1P";
        for (int i = 0; i < 3; i++) path[17 + i] = ext[i];
        if (f_open(&sfil, path, FA_CREATE_NEW | FA_WRITE) != FR_OK) { all = 0; continue; }
        int ok = k ? exp_csv(text_out, 0, s) : exp_s1p(text_out, 0, s);
        ok = (f_close(&sfil) == FR_OK) && ok;
        if (!ok) { f_unlink(path); all = 0; }                      /* never half a file */
    }
    return all;
}

/* Returns 1 (saved; name is "SHOT0007.BMP"), 0 (write error), -1 (no card). render() draws the whole screen. */
int shot_save(void (*render)(void), char *name)
{
    if (f_mount(&sfs, "", 1) != FR_OK) return -1;
    f_mkdir("SCREENS");
    char path[24] = "SCREENS/SHOT0000.BMP";
    for (; next_no < 10000; next_no++) {
        uint16_t n = next_no;
        for (int i = 3; i >= 0; i--) { path[12 + i] = (char)('0' + n % 10); n /= 10; }
        int t = taken(path, "S1P");
        if (!t) t = taken(path, "CSV");
        if (!t) t = taken(path, "BMP");                            /* last: path keeps this ending */
        if (t < 0) return 0;                                       /* a card that fails: do not try every number */
        if (!t) break;
    }
    if (next_no >= 10000) return 0;
    if (f_open(&sfil, path, FA_CREATE_NEW | FA_WRITE) != FR_OK) return 0;
    int ok = bmp_begin(at, 0, LV_W, LV_H);
    if (ok) {
        lv_capture_sink(bmp_win, bmp_run);
        render();
        lv_capture_sink(0, 0);
    }
    ok = bmp_end() && ok;
    ok = (f_close(&sfil) == FR_OK) && ok;
    if (!ok) { f_unlink(path); return 0; }
    for (int i = 0; i < 12; i++) name[i] = path[8 + i];
    name[12] = 0;
    next_no++;
    return 1;
}
