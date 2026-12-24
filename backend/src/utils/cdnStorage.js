const crypto = require('crypto');
const env = require('../config/env');

/**
 * Optional CDN upload via Cloudinary HTTP API (zero extra SDKs).
 * Returns { provider, cdnUrl } or null when CDN env vars are not configured.
 */
async function uploadToCdnIfConfigured(buffer, fileName, mimeType) {
  // 1. Cloudinary HTTP API
  if (env.cloudinaryCloudName && env.cloudinaryApiKey && env.cloudinaryApiSecret) {
    try {
      const timestamp = Math.floor(Date.now() / 1000);
      const folder = 'securecloud-drive';
      const toSign = `folder=${folder}&timestamp=${timestamp}${env.cloudinaryApiSecret}`;
      const signature = crypto.createHash('sha1').update(toSign).digest('hex');

      const form = new FormData();
      form.append('file', new Blob([buffer], { type: mimeType }), fileName);
      form.append('api_key', env.cloudinaryApiKey);
      form.append('timestamp', String(timestamp));
      form.append('folder', folder);
      form.append('signature', signature);

      const resourceType = mimeType.startsWith('video/')
        ? 'video'
        : mimeType.startsWith('image/')
          ? 'image'
          : 'raw';

      const res = await fetch(
        `https://api.cloudinary.com/v1_1/${env.cloudinaryCloudName}/${resourceType}/upload`,
        { method: 'POST', body: form }
      );
      if (res.ok) {
        const data = await res.json();
        if (data.secure_url) {
          return { provider: 'cloudinary', cdnUrl: data.secure_url };
        }
      }
    } catch (err) {
      console.error('[CDN Cloudinary Fallback]', err.message);
    }
  }

  // 2. Cloudflare R2 / S3 HTTP PUT (AWS SigV4)
  if (env.r2Endpoint && env.r2Bucket && env.r2AccessKeyId && env.r2SecretAccessKey) {
    try {
      const key = `${crypto.randomUUID()}-${fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const host = new URL(env.r2Endpoint).host;
      const now = new Date();
      const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
      const dateStamp = amzDate.slice(0, 8);
      const region = 'auto';
      const service = 's3';
      const payloadHash = crypto.createHash('sha256').update(buffer).digest('hex');
      const canonicalUri = `/${env.r2Bucket}/${key}`;
      const canonicalHeaders = `host:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
      const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
      const canonicalRequest = `PUT\n${canonicalUri}\n\n${canonicalHeaders}\n${signedHeaders}\n${payloadHash}`;
      const scope = `${dateStamp}/${region}/${service}/aws4_request`;
      const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${crypto
        .createHash('sha256')
        .update(canonicalRequest)
        .digest('hex')}`;

      const hmac = (k, d) => crypto.createHmac('sha256', k).update(d).digest();
      const kDate = hmac(`AWS4${env.r2SecretAccessKey}`, dateStamp);
      const kRegion = hmac(kDate, region);
      const kService = hmac(kRegion, service);
      const kSigning = hmac(kService, 'aws4_request');
      const signature = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex');

      const res = await fetch(`${env.r2Endpoint.replace(/\/$/, '')}${canonicalUri}`, {
        method: 'PUT',
        headers: {
          Host: host,
          'Content-Type': mimeType,
          'Cache-Control': 'public, max-age=31536000, immutable',
          'x-amz-content-sha256': payloadHash,
          'x-amz-date': amzDate,
          Authorization: `AWS4-HMAC-SHA256 Credential=${env.r2AccessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
        },
        body: buffer,
      });

      if (res.ok) {
        const publicBase = (env.r2PublicUrl || `${env.r2Endpoint}/${env.r2Bucket}`).replace(/\/$/, '');
        return { provider: 'r2', cdnUrl: `${publicBase}/${key}` };
      }
    } catch (err) {
      console.error('[CDN R2 Fallback]', err.message);
    }
  }

  return null;
}

module.exports = { uploadToCdnIfConfigured };
