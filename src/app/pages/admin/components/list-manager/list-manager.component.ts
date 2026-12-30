import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { GiftList } from '../../../../core/models';

@Component({
  selector: 'app-list-manager',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './list-manager.component.html',
  styleUrl: './list-manager.component.scss',
})
export class ListManagerComponent {
  @Input() activeLists: GiftList[] = [];
  @Input() archivedLists: GiftList[] = [];
  @Input() activeListId = '';
  @Input() isGlobalAdmin = false;
  @Input() editorOpen = false;
  @Input() listName = '';
  @Input() listDescription = '';
  @Input() descriptionOpen = false;
  @Output() listNameChange = new EventEmitter<string>();
  @Output() listDescriptionChange = new EventEmitter<string>();
  @Output() openEditor = new EventEmitter<void>();
  @Output() cancelEditor = new EventEmitter<void>();
  @Output() toggleDescription = new EventEmitter<void>();
  @Output() create = new EventEmitter<void>();
  @Output() select = new EventEmitter<string>();
  @Output() move = new EventEmitter<{ index: number; direction: -1 | 1 }>();
  @Output() archive = new EventEmitter<string>();
  @Output() delete = new EventEmitter<string>();
  @Output() restore = new EventEmitter<string>();
}
