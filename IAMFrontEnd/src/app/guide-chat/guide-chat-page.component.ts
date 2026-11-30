import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';

import { GuideChatService, GuideChatTurn } from '../core/services/guide-chat/guide-chat.service';
import { GuideChatComponent } from './guide-chat.component';

@Component({
  selector: 'app-guide-chat-page',
  standalone: true,
  imports: [GuideChatComponent],
  template: `
    <app-guide-chat
      [loading]="loading()"
      [error]="error()"
      [turns]="turns()"
      [question]="question()"
      (questionChange)="question.set($event)"
      (questionSubmitted)="ask($event)"
      (conversationCleared)="clearConversation()"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GuideChatPageComponent {
  private readonly chatService = inject(GuideChatService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly question = signal('');
  protected readonly turns = signal<GuideChatTurn[]>([]);

  protected ask(question: string): void {
    if (this.loading()) {
      return;
    }

    this.loading.set(true);
    this.error.set(null);

    const history = this.turns().slice(-3).map((turn) => ({
      question: turn.question,
      answer: truncateForContext(turn.answer),
    }));

    this.chatService.ask(question, history).pipe(
      finalize(() => this.loading.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (result) => {
        this.turns.update((turns) => [...turns, { question, answer: result.answer }]);
        this.question.set('');
      },
      error: (error: unknown) => this.error.set(messageForError(error)),
    });
  }

  protected clearConversation(): void {
    if (!this.loading()) {
      this.turns.set([]);
      this.question.set('');
      this.error.set(null);
    }
  }
}

function truncateForContext(answer: string): string {
  const suffix = ' [truncated]';
  if (answer.length <= 2000) {
    return answer;
  }
  let prefix = answer.slice(0, 2000 - suffix.length);
  if (/[\uD800-\uDBFF]$/.test(prefix)) {
    prefix = prefix.slice(0, -1);
  }
  return prefix + suffix;
}

function messageForError(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    switch (error.status) {
      case 0:
        return 'Could not reach the assistant. Check your connection and try again.';
      case 400:
        return 'The question could not be accepted. Please check it and try again.';
      case 401:
      case 403:
        return 'Your session is not authorized. Please sign in and try again.';
      case 429:
        return 'The assistant is busy. Please try again later.';
      case 502:
      case 503:
        return 'The assistant is currently unavailable. Please try again later.';
      case 504:
        return 'The assistant took too long to respond. Please try again.';
      default:
        return 'The assistant request failed. Please try again later.';
    }
  }

  return 'The assistant could not process your request. Please contact support.';
}
