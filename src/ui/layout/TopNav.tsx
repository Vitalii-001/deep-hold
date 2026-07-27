import { useUi } from '../uiStore';
import { Icon } from '../Icon';
import { NAV_ITEMS } from './navItems';

export function TopNav() {
  const activePanel = useUi((u) => u.activePanel);
  const setActivePanel = useUi((u) => u.setActivePanel);
  return (
    <nav className="top-nav">
      {NAV_ITEMS.map((n) => (
        <button
          key={n.id}
          data-hint={`nav-${n.id}`}
          className={activePanel === n.id ? 'active' : ''}
          onClick={() => setActivePanel(n.id)}
        >
            <span className={`nav-icon nav-icon-${n.icon}`}><Icon id={n.icon} /></span> {n.label}
        </button>
      ))}
    </nav>
  );
}
