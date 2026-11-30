import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, throwError } from 'rxjs';

import { APP_CONFIG } from '../../config/app-config.token';

export interface GuideChatAnswer {
  answer: string;
}

export interface GuideChatTurn {
  question: string;
  answer: string;
}

@Injectable({ providedIn: 'root' })
export class GuideChatService {
  private readonly http = inject(HttpClient);
  private readonly endpoint = validateEndpoint(inject(APP_CONFIG).ai?.questionUrl);

  ask(question: string, history: GuideChatTurn[]): Observable<GuideChatAnswer> {
    const endpoint = this.endpoint;
    if (endpoint instanceof Error) {
      return throwError(() => endpoint);
    }

    return this.http.post<unknown>(endpoint, { question, history }).pipe(map(parseAnswer));
  }
}

function validateEndpoint(endpoint: unknown): string | Error {
  if (typeof endpoint !== 'string' || !endpoint.trim()) {
    return new Error('The assistant endpoint is not configured.');
  }

  try {
    const url = new URL(endpoint);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return new Error('The assistant endpoint is invalid.');
    }
  } catch (error: unknown) {
    if (error instanceof TypeError) {
      return new Error('The assistant endpoint is invalid.');
    }
    throw error;
  }

  return endpoint;
}

function parseAnswer(response: unknown): GuideChatAnswer {
  if (
    typeof response !== 'object' ||
    response === null ||
    !('answer' in response) ||
    typeof response.answer !== 'string' ||
    !response.answer.trim()
  ) {
    throw new Error('The assistant returned an invalid answer.');
  }
  return { answer: response.answer };
}
