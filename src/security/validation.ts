/**
 * Percent-encode a single path segment using RFC 3986 rules.
 * encodeURIComponent leaves !'()* unescaped, but S3 (and AWS SigV4) expect them escaped.
 */
function encodeSegment(segment: string): string {
    return encodeURIComponent(segment).replace(
        /[!'()*]/g,
        (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase()
    );
}

/**
 * Encode a decoded path for use in a URL, keeping `/` as the segment separator.
 * e.g. `/docs/中文 报告.txt` -> `/docs/%E4%B8%AD%E6%96%87%20%E6%8A%A5%E5%91%8A.txt`
 */
export function encodePathSegments(path: string): string {
    return path.split('/').map(encodeSegment).join('/');
}

/**
 * Decode one path segment. Encoded slashes are rejected before decoding so that
 * `%2f` cannot smuggle a separator past the per-segment split.
 */
function decodeSegment(segment: string): string {
    if (/%2f|%5c/i.test(segment)) {
        throw new Error('Invalid path: encoded slash not allowed');
    }

    try {
        return decodeURIComponent(segment);
    } catch {
        throw new Error('Invalid path: malformed percent-encoding');
    }
}

/**
 * Decode a raw (percent-encoded) pathname segment by segment, exactly once.
 */
function decodePath(pathname: string): string {
    return pathname.split('/').map(decodeSegment).join('/');
}

/**
 * Validate an already decoded path: no traversal, no control characters.
 */
function validateDecodedPath(path: string): void {
    for (const segment of path.split('/')) {
        if (segment === '.' || segment === '..') {
            throw new Error('Invalid path: directory traversal not allowed');
        }
        if (/[\x00-\x1F\x7F]/.test(segment)) {
            throw new Error('Invalid path: control characters not allowed');
        }
    }
}

/**
 * Turn a raw pathname into the decoded S3 key (no leading slash).
 * This is the single decoding point for a request: nothing downstream decodes again.
 */
function resourcePathFromPathname(pathname: string): string {
    const path = decodePath(pathname);
    validateDecodedPath(path);

    return path.startsWith('/') ? path.slice(1) : path;
}

export function makeResourcePath(request: Request): string {
    return resourcePathFromPathname(new URL(request.url).pathname);
}

/**
 * Parse and validate a WebDAV `Destination` header.
 * The destination must be same-origin as the request; the returned path is decoded.
 */
export function makeDestinationPath(request: Request, destinationHeader: string): string {
    let destinationUrl: URL;
    try {
        destinationUrl = new URL(destinationHeader, request.url);
    } catch {
        throw new Error('Invalid destination: malformed URL');
    }

    if (destinationUrl.origin !== new URL(request.url).origin) {
        throw new Error('Invalid destination: must be same origin');
    }

    return resourcePathFromPathname(destinationUrl.pathname);
}

export function sanitizeError(error: any, includeDetails: boolean = false): string {
    if (includeDetails) {
        console.error('Error details:', error);
    }
    
    if (error.message?.includes('404')) return 'Not Found';
    if (error.message?.includes('403')) return 'Forbidden';
    if (error.message?.includes('Invalid path')) return error.message;
    
    return 'An error occurred';
}
