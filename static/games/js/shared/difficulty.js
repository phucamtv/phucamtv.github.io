const LEVELS = [
  { id: 'easy', label: 'Dễ' },
  { id: 'normal', label: 'Vừa' },
  { id: 'hard', label: 'Khó' },
];

// Three buttons, one pressed. Calls onChange('normal') once on creation.
export function createDifficultySelector(container, onChange) {
  const group = document.createElement('div');
  group.className = 'seg level';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Độ khó');

  let current = 'normal';
  const buttons = LEVELS.map(({ id, label }) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.level = id;
    btn.textContent = label;
    btn.setAttribute('aria-pressed', String(id === current));
    btn.addEventListener('click', () => {
      if (id === current) return;
      current = id;
      buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      onChange(id);
    });
    group.appendChild(btn);
    return btn;
  });

  container.appendChild(group);
  onChange(current);

  return function cleanup() {
    group.remove();
  };
}
