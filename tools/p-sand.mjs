export default async (page, shot) => {
  await page.waitForTimeout(3000); await shot("a");
  const t0 = await page.textContent("[data-st-time]"); console.log("time@3s", t0);
  await page.click("[data-st-secs='10']"); await page.waitForTimeout(12000); console.log("state", await page.textContent("[data-st-readout]"), await page.textContent("[data-st-time]"), "resendDisabled", await page.$eval("[data-st-resend]", e => e.disabled)); await shot("done");
  await page.click("[data-st-resend]"); await page.waitForTimeout(500); await shot("flip"); await page.waitForTimeout(1800); console.log("after flip", await page.textContent("[data-st-readout]"), await page.textContent("[data-st-time]")); await shot("after");
  await page.waitForTimeout(3000); console.log("later", await page.textContent("[data-st-time]")); await shot("run");
};
