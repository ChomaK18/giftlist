import { Component, EventEmitter, Input, Output } from '@angular/core';
import { Gift, GiftState } from '../../../../core/models';

@Component({
  selector: 'app-gift-card',
  standalone: true,
  templateUrl: './gift-card.component.html',
  styleUrl: './gift-card.component.scss',
})
export class GiftCardComponent {
  @Input() gift!: Gift;
  @Input() state: GiftState | null = null;
  @Input() canSeeState = false;
  @Input() isAdmin = false;
  @Input() isRecipient = false;
  @Input() isReservedByMe = false;
  @Input() isPending = false;
  @Output() edit = new EventEmitter<Gift>();
  @Output() delete = new EventEmitter<string>();
  @Output() reserve = new EventEmitter<string>();
  @Output() purchased = new EventEmitter<string>();
  @Output() release = new EventEmitter<string>();
  @Output() undoPurchased = new EventEmitter<string>();
}
