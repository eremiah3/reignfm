import Photo from './Photo';

export default function NewsHeadlineCard({ story, className = '', style }) {
  return (
    <article className={`news-headline-card${className ? ` ${className}` : ''}`} style={style}>
      <Photo
        name="news-hero"
        src={story.image}
        alt={story.title}
        className="news-headline-photo"
      />
      <div className="news-headline-copy">
        <span className="news-headline-category">{story.category || 'News'}</span>
        <h2>{story.title}</h2>
      </div>
    </article>
  );
}
