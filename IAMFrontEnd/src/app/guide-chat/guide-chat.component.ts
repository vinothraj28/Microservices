import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { GuideChatTurn } from '../core/services/guide-chat/guide-chat.service';

@Component({
  selector: 'app-guide-chat',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './guide-chat.component.html',
  styleUrl: './guide-chat.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GuideChatComponent {
  @Input() loading = false;
  @Input() error: string | null = null;
  @Input() question = '';
  @Input() turns: GuideChatTurn[] = [];
  @Output() readonly questionChange = new EventEmitter<string>();
  @Output() readonly questionSubmitted = new EventEmitter<string>();
  @Output() readonly conversationCleared = new EventEmitter<void>();

  protected submitQuestion(): void {
    const question = this.question.trim();
    if (!this.loading && question.length > 0 && question.length <= 1000) {
      this.questionSubmitted.emit(question);
    }
  }
}
