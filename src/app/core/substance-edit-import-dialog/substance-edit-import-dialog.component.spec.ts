import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ChangeDetectorRef, NO_ERRORS_SCHEMA } from '@angular/core';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { Subject } from 'rxjs';
import { ConfigService } from '@gsrs-core/config';
import { SubstanceService } from '@gsrs-core/substance/substance.service';
import { vi } from 'vitest';

import { SubstanceEditImportDialogComponent } from './substance-edit-import-dialog.component';

describe('SubstanceEditImportDialogComponent', () => {
  let component: SubstanceEditImportDialogComponent;
  let fixture: ComponentFixture<SubstanceEditImportDialogComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ SubstanceEditImportDialogComponent ],
      schemas: [ NO_ERRORS_SCHEMA ],
      providers: [
        { provide: Router, useValue: {} },
        // constructor reads configService.configData.isPfdaVersion directly.
        { provide: ConfigService, useValue: { configData: {} } },
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
        { provide: SubstanceService, useValue: { resetSubstanceIds: vi.fn(), checkSubstanceForDuplicateIds: vi.fn() } },
        { provide: MAT_DIALOG_DATA, useValue: {} }
      ]
    })
    .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(SubstanceEditImportDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

describe('SubstanceEditImportDialogComponent import', () => {
  let component: SubstanceEditImportDialogComponent;
  let dialogRef: { close: ReturnType<typeof vi.fn> };
  let service: { resetSubstanceIds: ReturnType<typeof vi.fn> };
  let checkbox: HTMLInputElement;
  let resetResponse: Subject<object>;
  const original = { substanceClass: 'chemical', uuid: 'existing-id' };

  beforeEach(() => {
    resetResponse = new Subject<object>();
    dialogRef = { close: vi.fn() };
    service = { resetSubstanceIds: vi.fn().mockReturnValue(resetResponse) };
    const cdr = { markForCheck: vi.fn() } as unknown as ChangeDetectorRef;
    component = new SubstanceEditImportDialogComponent(
      null, { configData: { isPfdaVersion: false } } as any,
      dialogRef as any, service as any, cdr, {}
    );
    component.record = JSON.stringify(original);
    component.loaded = true;
    // importSubstance() reads the checkbox from the document by id.
    checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.id = 'replaceIdsCheckbox';
    document.body.appendChild(checkbox);
  });

  afterEach(() => checkbox.remove());

  it('imports the uploaded JSON unchanged when reset is not selected', () => {
    component.importSubstance();

    expect(service.resetSubstanceIds).not.toHaveBeenCalled();
    expect(dialogRef.close).toHaveBeenCalledTimes(1);
    expect(dialogRef.close).toHaveBeenCalledWith(JSON.stringify(original));
  });

  it('waits for reset and imports the cleaned JSON as a string', () => {
    checkbox.checked = true;
    component.importSubstance();

    expect(service.resetSubstanceIds).toHaveBeenCalledWith(original);
    expect(dialogRef.close).not.toHaveBeenCalled();
    expect(component.loaded).toBe(false);

    const cleaned = { ...original, uuid: 'new-id' };
    resetResponse.next(cleaned);

    expect(dialogRef.close).toHaveBeenCalledTimes(1);
    expect(JSON.parse(dialogRef.close.mock.lastCall[0])).toEqual(cleaned);
  });

  it('keeps the dialog and uploaded JSON available after a reset failure', () => {
    checkbox.checked = true;
    component.importSubstance();
    resetResponse.error(new Error('server unavailable'));

    expect(dialogRef.close).not.toHaveBeenCalled();
    expect(component.record).toBe(JSON.stringify(original));
    expect(component.loaded).toBe(true);
    expect(component.message).toContain('Error resetting UUIDs');
  });

  it('imports pasted JSON without resetting', () => {
    component.currentTab = 1;
    component.pastedJSON = JSON.stringify(original);
    component.importSubstance();

    expect(dialogRef.close).toHaveBeenCalledTimes(1);
    expect(dialogRef.close).toHaveBeenCalledWith(component.pastedJSON);
  });

  it('sends parsed pasted JSON to reset and waits for its response', () => {
    component.currentTab = 1;
    component.pastedJSON = JSON.stringify(original);
    checkbox.checked = true;
    component.importSubstance();

    expect(service.resetSubstanceIds).toHaveBeenCalledWith(original);
    expect(dialogRef.close).not.toHaveBeenCalled();
    resetResponse.next({ ...original, uuid: 'new-id' });
    expect(dialogRef.close).toHaveBeenCalledTimes(1);
    expect(JSON.parse(dialogRef.close.mock.lastCall[0]).uuid).toBe('new-id');
  });
});
