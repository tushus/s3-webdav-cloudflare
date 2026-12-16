import { AwsClient } from 'aws4fetch';
import { Env } from '../config/types';
import { encodePathSegments } from '../security/validation';

export function createS3Client(env: Env): AwsClient {
    return new AwsClient({
        accessKeyId: env.S3_ACCESS_KEY_ID,
        secretAccessKey: env.S3_SECRET_ACCESS_KEY,
        region: env.S3_REGION,
        service: 's3',
    });
}

/**
 * Encode a decoded S3 key for use in a URL path or in the x-amz-copy-source header.
 * `/` is kept as the separator, every other segment is RFC 3986 encoded.
 */
export function encodeS3Key(key: string): string {
    return encodePathSegments(key);
}

export function getS3Url(env: Env, bucket: string, key?: string, queryParams?: string): string {
    const baseUrl = env.S3_ENDPOINT || `https://s3.${env.S3_REGION}.amazonaws.com`;
    const pathStyle = !!env.S3_ENDPOINT; // Use path-style for custom endpoints
    const encodedKey = key ? encodeS3Key(key) : undefined;
    const query = queryParams ? `?${queryParams}` : '';

    if (pathStyle) {
        // Path-style: https://endpoint/bucket/key
        const path = encodedKey ? `/${bucket}/${encodedKey}` : `/${bucket}`;
        return `${baseUrl}${path}${query}`;
    } else {
        // Virtual-hosted style: https://bucket.s3.region.amazonaws.com/key
        const host = `${bucket}.s3.${env.S3_REGION}.amazonaws.com`;
        const path = encodedKey ? `/${encodedKey}` : '/';
        return `https://${host}${path}${query}`;
    }
}
