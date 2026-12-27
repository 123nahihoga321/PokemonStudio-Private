import React from 'react';
import styled from 'styled-components';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { NavigationDatabaseStyle } from '@components/database/navigation/NavigationDatabase/NavigationDatabaseStyle';
import { NavigationDatabaseItem } from '@components/database/navigation/NavigationDatabaseItem';
import { NavigationDatabaseItemStyle } from '@components/database/navigation/NavigationDatabaseItem/NavigationDatabaseItemStyle';
import { useGlobalState } from '@src/GlobalStateProvider';
import { MapMenu } from './map';
import { EventMenu } from './event/EventMenu';

const WorldNavigationStyle = styled.div<{ $wide: boolean }>`
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  gap: 2px;
  flex: none;
  width: ${({ $wide }) => ($wide ? 320 : 176)}px;
`;

/** Above a list of maps or events the pages take two short rows, elsewhere one column */
const PagesStyle = styled(NavigationDatabaseStyle)<{ $wide: boolean }>`
  min-width: 0;
  padding: ${({ $wide }) => ($wide ? '16px 10px' : '24px 12px')};
  flex: ${({ $wide }) => ($wide ? 'none' : '1')};
  flex-flow: ${({ $wide }) => ($wide ? 'row wrap' : 'column')};
  gap: ${({ $wide }) => ($wide ? 2 : 4)}px;

  ${NavigationDatabaseItemStyle} {
    padding: ${({ $wide }) => ($wide ? '8px 10px' : '8px 16px')};
  }
`;

const ROUTES = {
  view: '/world/view',
  map: '/world/map',
  maplink: '/world/maplink2',
  characters: '/world/characters',
  scenes: '/world/scenes',
  quests: '/world/quests',
  memory: '/world/memory',
  checkpoints: '/world/checkpoints',
  events: '/world/events',
};
/** Pages with a list of their own under the menu */
const EVENT_MENU = [ROUTES.events];
const MAP_MENU = /^\/world\/(view|map|overview|maplink)/;

/** The story's pages in one place: Map, Characters, Scenes, Quests, Memory (H4.2, H4.4) */
export const WorldNavigation = () => {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const [{ projectData }] = useGlobalState();
  const isMapPage = MAP_MENU.test(pathname);
  const isEventPage = EVENT_MENU.includes(pathname);
  const wide = isMapPage || isEventPage;
  // event graphs are the older way: only shown to who has them (H4.4)
  const hasEvents = Object.keys(projectData?.events ?? {}).length > 0 || isEventPage;
  return (
    <WorldNavigationStyle $wide={wide}>
      <PagesStyle $wide={wide}>
        <NavigationDatabaseItem path={ROUTES.view} label={t('maps')} activeForced={isMapPage} />
        <NavigationDatabaseItem path={ROUTES.characters} label="Characters" />
        <NavigationDatabaseItem path={ROUTES.scenes} label="Scenes" />
        <NavigationDatabaseItem path={ROUTES.quests} label={t('quests')} />
        <NavigationDatabaseItem path={ROUTES.memory} label="Memory" />
        <NavigationDatabaseItem path={ROUTES.checkpoints} label="Checkpoints" />
        {hasEvents && <NavigationDatabaseItem path={ROUTES.events} label={t('events')} />}
      </PagesStyle>
      {isMapPage && <MapMenu />}
      {isEventPage && <EventMenu />}
    </WorldNavigationStyle>
  );
};
