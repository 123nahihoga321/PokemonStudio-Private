import React from 'react';
import styled from 'styled-components';
import { useTranslation } from 'react-i18next';
import { NavigationDatabaseStyle } from '@components/database/navigation/NavigationDatabase/NavigationDatabaseStyle';
import { NavigationDatabaseItem } from '@components/database/navigation/NavigationDatabaseItem';
import { MapMenu } from './map';
import { useLocation } from 'react-router-dom/dist';
import { EventMenu } from './event/EventMenu';

const WorldNavigationStyle = styled.div`
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  gap: 2px;
  min-width: 320px;
`;

const WorlMapsEventDiv = styled.div`
  display: flex;
  flex-direction: row;
  gap: 8px;
`;

const WorldBuildingNavigationStyle = styled(NavigationDatabaseStyle)`
  padding-bottom: 16px;
  gap: 16px;
`;

export const WorldNavigation = () => {
  const { t } = useTranslation();
  const location = useLocation();
  const isMapPage = !!location.pathname.match(/^\/world\/(view|map|overview|maplink)/);

  const routeLinks = {
    events: '/world/events',
    conversations: '/world/conversations',
    checkpoints: '/world/checkpoints',
    view: '/world/view',
    map: '/world/map',
    maplink: '/world/maplink2',
  };

  const getMenuComponent = (pathname: string) => {
    switch (pathname) {
      case routeLinks.view:
      case routeLinks.map:
      case routeLinks.maplink:
        return <MapMenu />;
      case routeLinks.events:
        return <EventMenu />;
      case routeLinks.conversations:
      case routeLinks.checkpoints:
        return null;
      default:
        return <MapMenu />;
    }
  };

  return (
    <WorldNavigationStyle>
      <WorldBuildingNavigationStyle>
        <WorlMapsEventDiv>
          <NavigationDatabaseItem path={routeLinks.view} label={t('maps')} activeForced={isMapPage} />
          <NavigationDatabaseItem path={routeLinks.events} label={t('events')} />
          <NavigationDatabaseItem path={routeLinks.conversations} label="Conversations" />
        </WorlMapsEventDiv>
        <NavigationDatabaseItem path={routeLinks.checkpoints} label="Checkpoints" />
      </WorldBuildingNavigationStyle>

      {getMenuComponent(location.pathname)}
    </WorldNavigationStyle>
  );
};
