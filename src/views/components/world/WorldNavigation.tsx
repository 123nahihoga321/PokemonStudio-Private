import React, { useState } from 'react';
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

  button.more {
    font: inherit;
    ${({ theme }) => theme.fonts.normalRegular}
    text-align: left;
    border: 0;
    border-radius: 8px;
    cursor: pointer;
    padding: 8px ${({ $wide }) => ($wide ? 10 : 16)}px;
    color: ${({ theme }) => theme.colors.text500};
    background: transparent;
  }
`;

const ROUTES = {
  view: '/world/view',
  map: '/world/map',
  maplink: '/world/maplink2',
  characters: '/world/characters',
  conversations: '/world/conversations',
  quests: '/world/quests',
  memory: '/world/memory',
  checkpoints: '/world/checkpoints',
  events: '/world/events',
  graph: '/world/quest-graph',
};
/** Pages with a list of their own under the menu */
const EVENT_MENU = [ROUTES.events];
const MAP_MENU = /^\/world\/(view|map|overview|maplink)/;

/** The story's pages in one place (H4.2): Map, Characters, Conversations, Quests, Memory */
export const WorldNavigation = () => {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const [{ projectData }] = useGlobalState();
  const [more, setMore] = useState(false);
  const isMapPage = MAP_MENU.test(pathname);
  const isEventPage = EVENT_MENU.includes(pathname);
  const wide = isMapPage || isEventPage;
  // event graphs are the older way: shown to who has them, one click away for everyone else
  const hasEvents = Object.keys(projectData?.events ?? {}).length > 0 || isEventPage;
  return (
    <WorldNavigationStyle $wide={wide}>
      <PagesStyle $wide={wide}>
        <NavigationDatabaseItem path={ROUTES.view} label={t('maps')} activeForced={isMapPage} />
        <NavigationDatabaseItem path={ROUTES.characters} label="Characters" />
        <NavigationDatabaseItem path={ROUTES.conversations} label="Conversations" />
        <NavigationDatabaseItem path={ROUTES.quests} label={t('quests')} />
        <NavigationDatabaseItem path={ROUTES.memory} label="Memory" />
        <NavigationDatabaseItem path={ROUTES.checkpoints} label="Checkpoints" />
        {hasEvents && <NavigationDatabaseItem path={ROUTES.events} label={t('events')} />}
        {(more || pathname === ROUTES.graph) && <NavigationDatabaseItem path={ROUTES.graph} label="Quest graph" />}
        {more && !hasEvents && <NavigationDatabaseItem path={ROUTES.events} label={t('events')} />}
        <button type="button" className="more" aria-expanded={more} onClick={() => setMore(!more)}>
          {more ? 'Less' : 'More…'}
        </button>
      </PagesStyle>
      {isMapPage && <MapMenu />}
      {isEventPage && <EventMenu />}
    </WorldNavigationStyle>
  );
};
