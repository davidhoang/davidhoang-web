import { syncPublicImages } from '../../scripts/lib/sync-public-images.mjs';

try {
  syncPublicImages();
  process.send?.({ ok: true });
} catch (e) {
  const err = e;
  process.send?.({ error: `${err?.code ?? 'ERR'}: ${err?.message ?? String(err)}` });
  process.exit(1);
}