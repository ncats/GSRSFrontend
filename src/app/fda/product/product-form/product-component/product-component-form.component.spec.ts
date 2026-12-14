import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NEVER, of } from 'rxjs';

import { By } from '@angular/platform-browser';
import { ProductComponentFormComponent } from './product-component-form.component';
import { ProductLotFormComponent } from '../product-lot-form/product-lot-form.component';
import { ProductManufactureItem } from '../../model/product.model';
import { ProductService } from '../../service/product.service';
import { AuthService } from '@gsrs-core/auth/auth.service';
import { ControlledVocabularyService } from '@gsrs-core/controlled-vocabulary/controlled-vocabulary.service';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { provideNativeDateAdapter } from '@angular/material/core';
import { NO_ERRORS_SCHEMA } from '@angular/core';

describe('ProductComponentFormComponent', () => {
  let component: ProductComponentFormComponent;
  let fixture: ComponentFixture<ProductComponentFormComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ MatIconModule, ProductComponentFormComponent ],
      // NO_ERRORS_SCHEMA: this "should create" test isn't the place to also stand up
      // every child component (app-cv-input, mat-form-field, etc.) this large form uses;
      // that belongs to their own specs.
      schemas: [ NO_ERRORS_SCHEMA ],
      providers: [
        { provide: ProductService, useValue: {} },
        { provide: ControlledVocabularyService, useValue: { getDomainVocabulary: () => NEVER } },
        { provide: AuthService, useValue: { getUser: () => null } },
        { provide: MatDialog, useValue: {} },
        provideNativeDateAdapter(),
      ]
    })
    .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(ProductComponentFormComponent);
    component = fixture.componentInstance;
    // template dereferences productComponent immediately (e.g. productManufacturers.length)
    component.productComponent = { productManufacturers: [], productLots: [] } as ProductManufactureItem;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should remove the deleted manufacturer row after the confirm dialog closes', () => {
    const productComponent = { productManufacturers: [{}, {}, {}], productLots: [] } as ProductManufactureItem;
    const productService = TestBed.inject(ProductService) as any;
    productService.deleteProductManufacturer = (_c: number, i: number) => productComponent.productManufacturers.splice(i, 1);
    (TestBed.inject(MatDialog) as any).open = () => ({ afterClosed: () => of(true) });
    fixture.componentRef.setInput('productComponent', productComponent);
    fixture.detectChanges();
    const rows = () => Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('legend'))
      .filter(legend => legend.textContent.includes('Manufacturer Item Code')).length;
    expect(rows()).toBe(3);

    // Called directly, like a dialog callback, so no template event marks the view dirty.
    component.confirmDeleteProductManufacturer(0, 0);
    fixture.detectChanges();
    expect(rows()).toBe(2);
  });

  it('should remove a lot from this OnPush parent when the child lot form deletes it', () => {
    const productComponent = { productManufacturers: [], productLots: [1, 2, 3].map(() => ({ productIngredients: [] })) } as ProductManufactureItem;
    const productService = TestBed.inject(ProductService) as any;
    productService.deleteProductLot = (_c: number, i: number) => productComponent.productLots.splice(i, 1);
    (TestBed.inject(MatDialog) as any).open = () => ({ afterClosed: () => of(true) });
    fixture.componentRef.setInput('productComponent', productComponent);
    fixture.detectChanges();
    const lotForms = () => fixture.debugElement.queryAll(By.directive(ProductLotFormComponent));
    expect(lotForms().length).toBe(3);

    // The child's markForCheck() must also mark this parent, which renders the lot list.
    lotForms()[0].componentInstance.confirmDeleteProductLot(0, 0);
    fixture.detectChanges();
    expect(lotForms().length).toBe(2);
  });
});
