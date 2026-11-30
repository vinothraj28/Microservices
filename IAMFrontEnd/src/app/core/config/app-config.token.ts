import { InjectionToken } from '@angular/core';

export interface AppConfig {
  auth: {
    registerUrl: string;
    authenticateUrl: string;
    verifyMfaUrl: string;
    authorizeBaseUrl: string;
    tokenUrl: string;
    clientId: string;
    redirectUri: string;
    scope: string;
    postLoginRedirectAllowList: string[];
    refreshTokenUrl: string;
  };
  mfa: {
    setupUrl: string;
    confirmUrl: string;
  };
  ai?: {
    questionUrl: string;
  };
  movie: {
    registerUrl: string;
    updateUrl: string;
    deleteUrl: string;
    getMovieByIdUrl: string;
    getAllMoviesUrl: string;
    getImageById: string;
  };
  theater: {
    registerUrl: string;
    updateUrl: string;
    deleteUrl: string;
    getTheaterByIdUrl: string;
    getAllTheatersUrl: string;
    screen: {
      registerUrl: string;
      updateUrl: string;
      deleteUrl: string;
      listUrl: string;
      getScreenByIdUrl: string;
      getAllScreensUrl: string;
      getSeatLayoutByScreenIdUrl: string;
    };
  };
  show: {
    createUrl: string;
    updateUrl: string;
    getByIdUrl: string;
    getByMovieUrl: string;
    getByTheaterUrl: string;
    getSeatsUrl: string;
    getAllUrl: string;
  };
  booking: {
    createUrl: string;
    confirmUrl: string;
  };
  payment: {
    initiateUrl: string;
    processUrl: string;
    statusUrl: string;
  };
  ticket: {
    generateUrl: string;
    byBookingUrl: string;
  };
  search: {
    searchShowsUrl: string;
    searchSuggestionsUrl: string;
  };
  seat: {
    lockUrl: string;
  };
}

export const APP_CONFIG = new InjectionToken<AppConfig>('app.config');
