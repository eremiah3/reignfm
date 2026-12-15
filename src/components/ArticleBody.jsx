import GuardianAttribution from './GuardianAttribution';

function renderText(block, blockIndex) {
  const segments = Array.isArray(block.segments) && block.segments.length
    ? block.segments
    : [{ type: 'text', text: block.text }];
  return segments.map((segment, segmentIndex) => {
    if (segment.type === 'link') {
      try {
        const url = new URL(segment.url);
        if (url.protocol === 'https:' || url.protocol === 'http:') {
          return <a key={`${blockIndex}-${segmentIndex}`} href={url.href} target="_blank" rel="noopener noreferrer">{segment.text}</a>;
        }
      } catch {
        return <span key={`${blockIndex}-${segmentIndex}`}>{segment.text}</span>;
      }
      return <span key={`${blockIndex}-${segmentIndex}`}>{segment.text}</span>;
    }
    return <span key={`${blockIndex}-${segmentIndex}`}>{segment.text}</span>;
  });
}

function renderImage(block, index) {
  let url;
  try {
    url = new URL(block.url);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  return (
    <figure key={index} className="art-figure">
      <img src={url.href} alt={block.alt || ''} loading="lazy" decoding="async" referrerPolicy="no-referrer" />
      {block.caption && <figcaption>{block.caption}</figcaption>}
    </figure>
  );
}

function renderBlocks(blocks) {
  const content = [];
  let listItems = [];
  let listKey = 0;

  const flushList = () => {
    if (!listItems.length) return;
    content.push(<ul key={`list-${listKey++}`}>{listItems}</ul>);
    listItems = [];
  };

  blocks.forEach((block, index) => {
    if (block.type === 'li') {
      listItems.push(<li key={index}>{renderText(block, index)}</li>);
      return;
    }

    flushList();
    if (block.type === 'image') {
      const figure = renderImage(block, index);
      if (figure) content.push(figure);
    } else if (block.type === 'h') content.push(<h3 key={index}>{renderText(block, index)}</h3>);
    else if (block.type === 'quote') content.push(<blockquote key={index}>{renderText(block, index)}</blockquote>);
    else content.push(<p key={index}>{renderText(block, index)}</p>);
  });
  flushList();
  return content;
}

export default function ArticleBody({ article }) {
  const canRepublish = article.republicationAllowed === true
    && article.republicationPermission === 'verified';
  const content = renderBlocks(canRepublish && Array.isArray(article.body) ? article.body : []);
  const bodyAvailable = canRepublish && content.length > 0;

  return (
    <div className="art-body" id="news-modal-summary">
      {content.length
        ? content
        : <p>{article.summary || 'A summary is not available for this story.'}</p>}
      {!bodyAvailable && (
        <p className="art-credit">
          {canRepublish
            ? 'The full text is not available in this reader format.'
            : 'Full article text is not available for republication under the current permissions.'}
        </p>
      )}
      {article.copyrightNotice && <p className="art-credit">{article.copyrightNotice}</p>}
      <p className="art-credit">
        <a href={article.url} target="_blank" rel="noreferrer">Read the full story on The Guardian</a>
      </p>
      <GuardianAttribution />
    </div>
  );
}