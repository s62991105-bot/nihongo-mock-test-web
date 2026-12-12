import { Fragment } from 'react';
import { parseFurigana } from '../utils/furigana';

interface FuriganaTextProps {
  text?: string | null;
  className?: string;
}

/**
 * Renders text containing furigana markup ({漢字|かんじ} or 漢字[かんじ])
 * as <ruby>漢字<rt>かんじ</rt></ruby>. Plain text passes through unchanged.
 */
export function FuriganaText({ text, className }: FuriganaTextProps) {
  if (!text) return null;
  const segments = parseFurigana(text);

  return (
    <span className={className}>
      {segments.map((seg, index) =>
        seg.kind === 'ruby' ? (
          <ruby
            key={index}
            style={{ rubyPosition: 'over', rubyAlign: 'center' }}
          >
            {seg.base}
            <rt
              style={{
                fontSize: '0.5em',
                lineHeight: 1,
                color: '#64748b',
                fontWeight: 500,
                letterSpacing: 0,
                userSelect: 'none',
              }}
            >
              {seg.reading}
            </rt>
          </ruby>
        ) : (
          <Fragment key={index}>{seg.text}</Fragment>
        )
      )}
    </span>
  );
}
