export default async function run(page) {
  const boot = await page.waitForFunction(() => {
    const el = document.getElementById('st-enroll');
    if (!el) return false;
    const t = el.textContent || '';
    return t.startsWith('Moteur prêt') || t.startsWith('Parent déjà') || t.startsWith('Modèles') || t.startsWith('Moteur de reconnaissance introuvable');
  }, { timeout: 45000 }).then(() => page.evaluate(() => ({
    enroll: document.getElementById('st-enroll').textContent,
    verify: document.getElementById('st-verify').textContent,
    confirmDisabled: document.getElementById('btn-confirm').disabled,
    enrollDisabled: document.getElementById('btn-enroll').disabled,
    backend: window.faceapi && window.faceapi.tf ? window.faceapi.tf.getBackend() : null
  })));

  const imgUrl = 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d3/Albert_Einstein_Head.jpg/440px-Albert_Einstein_Head.jpg';
  const piped = await page.evaluate(async (url) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    canvas.getContext('2d').drawImage(img, 0, 0);
    const stream = canvas.captureStream(8);
    navigator.mediaDevices.getUserMedia = async () => stream;
    const opt = new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.4 });
    const det = await faceapi.detectSingleFace(canvas, opt).withFaceLandmarks().withFaceDescriptor();
    return { w: canvas.width, h: canvas.height, found: !!det, score: det ? det.detection.score : 0 };
  }, imgUrl);

  if (!piped.found) return { boot, piped, stopped: 'no face on reference image' };

  await page.click('#btn-enroll');
  await page.waitForFunction(() => document.getElementById('btn-enroll').textContent.includes('Enregistrer'));
  await page.waitForFunction(() => document.getElementById('vid-enroll').readyState >= 2);
  await page.click('#btn-enroll');
  await page.waitForFunction(() => {
    const t = document.getElementById('st-enroll').textContent;
    return t.includes('enregistré') || t.includes('Aucun visage') || t.includes('Une seule');
  });

  await page.click('#btn-verify');
  await page.waitForFunction(() => document.getElementById('btn-verify').textContent.includes('Comparer'));
  await page.waitForFunction(() => document.getElementById('vid-verify').readyState >= 2);
  await page.click('#btn-verify');
  await page.waitForFunction(() => {
    const t = document.getElementById('st-verify').textContent;
    return t.includes('Parent reconnu') || t.includes('Visage différent') || t.includes('Aucun visage') || t.includes('Une seule');
  });

  return page.evaluate(() => ({
    enroll: document.getElementById('st-enroll').textContent,
    verify: document.getElementById('st-verify').textContent,
    line: document.getElementById('id-line').textContent,
    confirmDisabled: document.getElementById('btn-confirm').disabled,
    photo: !!document.getElementById('img-enroll').getAttribute('src')
  }));
}
