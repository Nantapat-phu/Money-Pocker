import './empty-cards.css'

/** Holds the place of a page that is still loading. It fills the window, so the footer does not jump when the page comes. */
export const EmptyCards = () => (
  <div className="empty-cards" aria-busy>
    <i />
    <div className="cards"><div className="card" /><div className="card" /><div className="card" /></div>
  </div>
)
