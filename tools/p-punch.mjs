export default async (page, shot) => {
  const hs = await page.$$("[data-pc-hole]");
  await hs[0].click(); await hs[2].focus(); await page.keyboard.press("Space"); await hs[3].click(); await page.waitForTimeout(80); await shot("mid");
  await page.waitForTimeout(2500);
  console.log("mask", await page.textContent("[data-pc-hex]"), await page.textContent("[data-pc-bits]"), "count", await page.textContent("[data-pc-count]"));
  await hs[3].click(); await hs[0].click(); await page.waitForTimeout(400); await shot("end");
  console.log("after off", await page.textContent("[data-pc-hex]"), await page.getAttribute("[data-pc-hole]","aria-checked"));
  for (let i=0;i<6;i++){ await hs[i].click(); } await page.waitForTimeout(2500); await shot("full");
};
