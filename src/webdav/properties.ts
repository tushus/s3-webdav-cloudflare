import { S3Object, DavProperties } from '../config/types';
import { escapeXml } from '../utils/xml';
import { encodePathSegments } from '../security/validation';

export function fromS3Object(object: S3Object | null | undefined): DavProperties {
    if (object === null || object === undefined) {
        return {
            creationdate: new Date().toUTCString(),
            displayname: undefined,
            getcontentlanguage: undefined,
            getcontentlength: '0',
            getcontenttype: 'httpd/unix-directory',
            getetag: undefined,
            getlastmodified: new Date().toUTCString(),
            resourcetype: '<collection />',
        };
    }

    const isCollection = object.metadata?.resourcetype === '<collection />';

    return {
        creationdate: object.lastModified.toUTCString(),
        displayname: object.contentDisposition,
        getcontentlanguage: object.contentLanguage,
        getcontentlength: object.size.toString(),
        getcontenttype: isCollection ? 'httpd/unix-directory' : (object.contentType ?? 'application/octet-stream'),
        getetag: object.etag,
        getlastmodified: object.lastModified.toUTCString(),
        resourcetype: object.metadata?.resourcetype ?? '',
    };
}

/**
 * Build one <D:response> element.
 *
 * `hrefPath` must be the DECODED path (e.g. `/docs/中文.txt`); the href is encoded
 * here, so callers must never pass an already encoded pathname.
 */
export function generatePropfindResponse(object: S3Object | null, hrefPath: string): string {
    let props = fromS3Object(object);
    let decodedHref = hrefPath;
    
    if ((object === null || props.resourcetype === '<collection />') && !decodedHref.endsWith('/')) {
        decodedHref += '/';
    }
    
    if (object !== null && props.resourcetype !== '<collection />' && decodedHref.endsWith('/')) {
        decodedHref = decodedHref.slice(0, -1);
    }

    const href = escapeXml(encodePathSegments(decodedHref));

    return `
    <D:response>
        <D:href>${href}</D:href>
        <D:propstat>
            <D:prop>
            ${Object.entries(props)
                .filter(([_, value]) => value !== undefined && value !== '')
                .map(([key, value]) => `<D:${key}>${escapeXml(value!)}</D:${key}>`)
                .join('\n\t\t\t\t')}
            </D:prop>
            <D:status>HTTP/1.1 200 OK</D:status>
        </D:propstat>
    </D:response>`;
}
