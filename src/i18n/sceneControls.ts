export const sceneControlsPl = {
  'crowd.ariaLabel': 'Symulowana widownia',
  'crowd.heading': 'Symulacja widowni',
  'crowd.description': 'Porównaj perspektywę na pustej i pełnej trybunie.',
  'crowd.empty': 'Puste trybuny',
  'crowd.filled': 'Z kibicami',
  'crowd.open3d': 'Przejdź do stadionu 3D, aby porównać widownię.',
  'crowd.unavailable': 'Symulacja widowni jest niedostępna w tym widoku.',
  'crowd.note': 'Poglądowe sylwetki · niezależne od dostępności biletów.',
} as const;

export const sceneControlsEn = {
  'crowd.ariaLabel': 'Simulated crowd',
  'crowd.heading': 'Crowd simulation',
  'crowd.description': 'Compare the view with an empty and a full stand.',
  'crowd.empty': 'Empty stands',
  'crowd.filled': 'With fans',
  'crowd.open3d': 'Switch to the 3D stadium to compare the crowd.',
  'crowd.unavailable': 'Crowd simulation is unavailable in this view.',
  'crowd.note': 'Illustrative figures · independent of ticket availability.',
} as const satisfies Record<keyof typeof sceneControlsPl, string>;
