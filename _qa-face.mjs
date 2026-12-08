export default async function run(page) {
  const boot = await page.waitForFunction(() => {
    const t = document.getElementById('st-enroll')?.textContent || '';
    return t.startsWith('Moteur prêt') || t.startsWith('Parent déjà') || t.startsWith('Modèles') || t.startsWith('Moteur de reconnaissance introuvable');
  }, { timeout: 60000 }).then(() => page.evaluate(() => ({
    enroll: document.getElementById('st-enroll').textContent,
    backend: window.faceapi?.tf?.getBackend?.() || null,
    failed: performance.getEntriesByType('resource').filter((r) => r.responseStatus >= 400).map((r) => r.responseStatus + ' ' + r.name)
  })));

  if (!boot.enroll.startsWith('Moteur prêt') && !boot.enroll.startsWith('Parent déjà')) {
    return { boot };
  }

  const piped = await page.evaluate(async () => {
    const load = async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext('2d').drawImage(img, 0, 0);
      return c;
    };
    const opt = new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.4 });
    const source = await load('/_qa/bbt1.jpg');
    const dets = await faceapi.detectAllFaces(source, opt);
    if (!dets.length) return { found: 0 };
    const ranked = [...dets].sort((a, b) => b.box.area - a.box.area);
    const stage = document.createElement('canvas');
    stage.width = 480;
    stage.height = 640;
    const ctx = stage.getContext('2d');
    const paint = (det) => {
      const box = det.box;
      const pad = Math.round(Math.max(box.width, box.height) * 0.35);
      ctx.fillStyle = '#1c2634';
      ctx.fillRect(0, 0, 480, 640);
      ctx.drawImage(source, box.x - pad, box.y - pad, box.width + pad * 2, box.height + pad * 2, 40, 30, 400, 560);
    };
    paint(ranked[0]);
    setInterval(() => paint(window.__face || ranked[0]), 120);
    window.__setFace = (i) => { window.__face = ranked[i] || ranked[0]; paint(window.__face); };
    const stream = stage.captureStream(8);
    navigator.mediaDevices.getUserMedia = async () => stream;
    const check = await faceapi.detectAllFaces(stage, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.45 }));
    return { found: dets.length, stageFaces: check.length, score: check[0]?.score || 0 };
  });

  if (!piped.stageFaces) return { boot, piped };

  await page.click('#btn-enroll');
  await page.waitForFunction(() => document.getElementById('btn-enroll').textContent.includes('Enregistrer'));
  await page.waitForFunction(() => document.getElementById('vid-enroll').readyState >= 2);
  await page.click('#btn-enroll');
  await page.waitForFunction(() => /enregistré|Aucun visage|Une seule/.test(document.getElementById('st-enroll').textContent));

  await page.click('#btn-verify');
  await page.waitForFunction(() => document.getElementById('btn-verify').textContent.includes('Comparer'));
  await page.waitForFunction(() => document.getElementById('vid-verify').readyState >= 2);
  await page.click('#btn-verify');
  await page.waitForFunction(() => /Parent reconnu|Visage différent|Aucun visage|Une seule/.test(document.getElementById('st-verify').textContent));
  const same = await page.evaluate(() => ({
    enroll: document.getElementById('st-enroll').textContent,
    verify: document.getElementById('st-verify').textContent,
    line: document.getElementById('id-line').textContent,
    confirmDisabled: document.getElementById('btn-confirm').disabled
  }));

  await page.evaluate(() => { window.__setFace(1); document.getElementById('st-verify').textContent = '…'; });
  await page.waitForTimeout(500);
  await page.click('#btn-verify');
  await page.waitForFunction(() => document.getElementById('st-verify').textContent !== '…');
  const other = await page.evaluate(() => ({
    verify: document.getElementById('st-verify').textContent,
    confirmDisabled: document.getElementById('btn-confirm').disabled,
    line: document.getElementById('id-line').textContent
  }));

  await page.locator('#col-1').screenshot({ path: 'c:/Users/ds pcc/techsphere/_qa/enroll.png' });
  await page.locator('#col-4').screenshot({ path: 'c:/Users/ds pcc/techsphere/_qa/verify.png' });
  return { boot, piped, same, other };
}
