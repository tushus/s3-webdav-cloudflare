import { AwsClient } from 'aws4fetch';
import { Env } from '../config/types';
import { S3Object } from '../config/types';
import { getS3Url } from './client';
import { parseXmlToObjects, parseXmlToFolders } from './xml-parser';

/**
 * RFC 3986 encode a query parameter value. `URLSearchParams` encodes a space as
 * `+`, which S3 reads as a literal plus instead of a space.
 */
function encodeQueryValue(value: string): string {
    return encodeURIComponent(value).replace(
        /[!'()*]/g,
        (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase()
    );
}

function buildQuery(params: Record<string, string | undefined>): string {
    return Object.entries(params)
        .filter((entry): entry is [string, string] => entry[1] !== undefined)
        .map(([key, value]) => `${encodeQueryValue(key)}=${encodeQueryValue(value)}`)
        .join('&');
}

export async function* listAll(
    aws: AwsClient,
    env: Env,
    bucket: string,
    prefix: string,
    isRecursive: boolean = false
) {
    let continuationToken: string | undefined = undefined;
    
    do {
        const query = buildQuery({
            'list-type': '2',
            prefix: prefix,
            ...(isRecursive ? {} : { delimiter: '/' }),
            'continuation-token': continuationToken,
        });

        const url = getS3Url(env, bucket, undefined, query);
        const response = await aws.fetch(url);
        
        if (!response.ok) {
            throw new Error(`S3 API error: ${response.status} ${response.statusText}`);
        }

        const xmlText = await response.text();
        const objects = parseXmlToObjects(xmlText);
        const folders = isRecursive ? [] : parseXmlToFolders(xmlText);

        for (const object of [...folders, ...objects]) {
            if (object.key === prefix && object.size === 0) {
                continue;
            }
            yield object;
        }

        const truncatedMatch = /<IsTruncated>(.*?)<\/IsTruncated>/.exec(xmlText);
        const isTruncated = truncatedMatch?.[1] === 'true';
        
        if (isTruncated) {
            const tokenMatch = /<NextContinuationToken>(.*?)<\/NextContinuationToken>/.exec(xmlText);
            continuationToken = tokenMatch?.[1];
        } else {
            continuationToken = undefined;
        }
    } while (continuationToken);
}
