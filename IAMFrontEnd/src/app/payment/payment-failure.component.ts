import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-payment-failure',
  standalone: true,
  imports: [RouterLink],
  template: `
    <main class="payment-result">
      <h2>Payment failed</h2>
      <p role="alert">Your booking has not been confirmed. You can check the payment status again while the booking is pending, or contact support.</p>
      <a routerLink="/base/payment">Check payment status</a>
      <a routerLink="/base/payment" [queryParams]="{ retry: true }">Retry payment</a>
    </main>
  `,
  styles: [`
    .payment-result {
      display: grid;
      max-width: 32rem;
      margin: 2rem auto;
      padding: 2rem;
      gap: 0.75rem;
    }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaymentFailureComponent {}
