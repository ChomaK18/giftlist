import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';

interface AllowedUserView {
  id: string;
  email: string;
  displayName: string | null;
  active: boolean;
}

@Component({
  selector: 'app-allowed-users',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './allowed-users.component.html',
  styleUrl: './allowed-users.component.scss',
})
export class AllowedUsersComponent {
  @Input() users: AllowedUserView[] = [];
  @Input() email = '';
  @Input() name = '';
  @Output() emailChange = new EventEmitter<string>();
  @Output() nameChange = new EventEmitter<string>();
  @Output() add = new EventEmitter<void>();
  @Output() remove = new EventEmitter<string>();
}
