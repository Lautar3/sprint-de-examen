import { Fragment, type MouseEvent, type PointerEvent } from 'react';
import { ExternalLink } from 'lucide-react';

export type LinkifiedSegment =
  | { kind: 'text'; value: string }
  | { kind: 'link'; label: string; href: string };

const URL_REGEX =
  /(https?:\/\/[^\s<>"{}|\\^`[\]]+|www\.[^\s<>"{}|\\^`[\]]+)/gi;

const TRAILING_PUNCTUATION_REGEX = /[.,;:!?'"»)]+$/;

/**
 * Validates and normalizes a raw URL string.
 * Only permits http: and https: protocols. Adds https:// for www. URLs.
 */
export function toSafeHttpUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  const candidate = /^www\./i.test(trimmed) ? `https://${trimmed}` : trimmed;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

/**
 * Splits plain text into alternating text and safe clickable URL segments,
 * trimming trailing sentence punctuation cleanly while preserving balanced parens.
 */
export function parseTextWithLinks(text: string): LinkifiedSegment[] {
  if (!text) return [];

  const segments: LinkifiedSegment[] = [];
  let lastIndex = 0;

  URL_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = URL_REGEX.exec(text)) !== null) {
    const matchStart = match.index;
    const rawMatch = match[0];

    if (matchStart > lastIndex) {
      segments.push({ kind: 'text', value: text.slice(lastIndex, matchStart) });
    }

    // Trim trailing sentence punctuation, keeping balanced parentheses inside URLs
    let urlPart = rawMatch;
    let trailingPart = '';

    while (urlPart.length > 0 && TRAILING_PUNCTUATION_REGEX.test(urlPart)) {
      const lastChar = urlPart[urlPart.length - 1];
      if (lastChar === ')') {
        const openCount = (urlPart.match(/\(/g) ?? []).length;
        const closeCount = (urlPart.match(/\)/g) ?? []).length;
        if (closeCount <= openCount) break;
      }
      trailingPart = lastChar + trailingPart;
      urlPart = urlPart.slice(0, -1);
    }

    const safeHref = toSafeHttpUrl(urlPart);
    if (safeHref) {
      segments.push({ kind: 'link', label: urlPart, href: safeHref });
    } else {
      segments.push({ kind: 'text', value: urlPart });
    }

    if (trailingPart) {
      segments.push({ kind: 'text', value: trailingPart });
    }

    lastIndex = matchStart + rawMatch.length;
  }

  if (lastIndex < text.length) {
    segments.push({ kind: 'text', value: text.slice(lastIndex) });
  }

  return segments;
}

interface LinkifiedTextProps {
  text: string;
  linkClassName?: string;
  disableLinks?: boolean;
}

export function LinkifiedText({
  text,
  linkClassName = 'wb-sticky-link',
  disableLinks = false,
}: LinkifiedTextProps) {
  const segments = parseTextWithLinks(text);

  const stopAll = (
    e: MouseEvent<HTMLAnchorElement> | PointerEvent<HTMLAnchorElement>
  ) => {
    e.stopPropagation();
  };

  return (
    <>
      {segments.map((segment, idx) => {
        if (segment.kind === 'text') {
          return <Fragment key={idx}>{segment.value}</Fragment>;
        }

        if (disableLinks) {
          return (
            <span key={idx} className={linkClassName}>
              <span>{segment.label}</span>
              <ExternalLink
                size={11}
                strokeWidth={2}
                className="wb-sticky-link-icon"
                aria-hidden="true"
              />
            </span>
          );
        }

        return (
          <a
            key={idx}
            href={segment.href}
            target="_blank"
            rel="noopener noreferrer"
            className={linkClassName}
            onPointerDown={stopAll}
            onClick={stopAll}
            onDoubleClick={stopAll}
            title={`Abrir enlace en una nueva pestaña: ${segment.href}`}
          >
            <span>{segment.label}</span>
            <ExternalLink
              size={11}
              strokeWidth={2}
              className="wb-sticky-link-icon"
              aria-hidden="true"
            />
          </a>
        );
      })}
    </>
  );
}
