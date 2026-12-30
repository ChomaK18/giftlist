import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-gift-editor',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './gift-editor.component.html',
  styleUrl: './gift-editor.component.scss',
})
export class GiftEditorComponent {
  @Input() open = false;
  @Input() editingId = '';
  @Input() name = '';
  @Input() description = '';
  @Input() descriptionOpen = false;
  @Output() openEditor = new EventEmitter<void>();
  @Output() cancel = new EventEmitter<void>();
  @Output() save = new EventEmitter<void>();
  @Output() toggleDescription = new EventEmitter<void>();
  @Output() nameChange = new EventEmitter<string>();
  @Output() descriptionChange = new EventEmitter<string>();
}
