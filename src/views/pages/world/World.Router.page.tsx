import React, { useState } from 'react';
import { Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import MapLinkPage from '@pages/world/MapLink.page';
import { WorldNavigation } from '@components/world/WorldNavigation';
import { MapPage } from '@pages/world/Map.page';
import { RouterPageStyle } from '@components/pages';
import { MapViewPage } from '@pages/world/MapView.page';
import MapLinkV2Page from './MapLinkV2.page';
import { EventPage } from './Event.page';
import { ScenesPage } from './Scenes.page';
import { CheckpointsPage } from './Checkpoints.page';
import { MemoryPage } from './Memory.page';
import { CharactersPage } from '@pages/database/Characters.page';
import { QuestPage } from '@pages/database/Quest.page';

const WorldRouterComponent = () => {
  // on a small screen the map view needs the room of the list
  const [showList, setShowList] = useState(() => window.innerWidth >= 1500);
  const { pathname, state } = useLocation() as { pathname: string; state: { stage?: unknown } | null };
  const isView = pathname === '/world/view';
  return (
    <RouterPageStyle>
      {(isView ? showList && !state?.stage : true) && <WorldNavigation />}
      <Routes>
        <Route path="maplink" element={<MapLinkPage />} />
        <Route path="maplink2" element={<MapLinkV2Page />} />
        <Route path="events" element={<EventPage />} />
        <Route path="scenes" element={<ScenesPage />} />
        <Route path="conversations" element={<Navigate to="/world/scenes" replace />} />
        <Route path="checkpoints" element={<CheckpointsPage />} />
        <Route path="characters" element={<CharactersPage />} />
        <Route path="quests" element={<QuestPage />} />
        <Route path="quest-graph" element={<Navigate to="/world/quests?view=overview" replace />} />
        <Route path="memory" element={<MemoryPage />} />
        <Route path="region" element={<Outlet />} />
        <Route path="map" element={<MapPage />} />
        <Route path="view" element={<MapViewPage listShown={showList} onToggleList={() => setShowList(!showList)} />} />
        <Route path="overview" element={<Navigate to="/world/view" replace />} />
        <Route path="/" element={<Navigate to="view" replace />} />
      </Routes>
    </RouterPageStyle>
  );
};

export default WorldRouterComponent;
