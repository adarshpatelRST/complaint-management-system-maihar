import crypto from 'crypto';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../config/env.js';

const s3Client = env.awsS3Bucket
  ? new S3Client({ region: env.awsRegion })
  : null;

export type UploadFolder = 'complaints' | 'works' | 'news';

export async function createPresignedUpload(
  folder: UploadFolder,
  contentType: 'image/jpeg' | 'image/webp' | 'image/png'
) {
  const ext = contentType === 'image/webp' ? 'webp' : contentType === 'image/png' ? 'png' : 'jpg';
  const key = `${folder}/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${ext}`;

  if (!s3Client || !env.awsS3Bucket) {
    return {
      mode: 'mock',
      key,
      uploadUrl: null,
      publicUrl: `/uploads/${key}`,
    };
  }

  const command = new PutObjectCommand({
    Bucket: env.awsS3Bucket,
    Key: key,
    ContentType: contentType,
  });

  const uploadUrl = await getSignedUrl(s3Client, command, { expiresIn: 300 });
  const publicBase = env.awsCloudfrontDomain
    ? `https://${env.awsCloudfrontDomain.replace(/^https?:\/\//, '')}`
    : `https://${env.awsS3Bucket}.s3.${env.awsRegion}.amazonaws.com`;

  return {
    mode: 's3',
    key,
    uploadUrl,
    publicUrl: `${publicBase}/${key}`,
  };
}
