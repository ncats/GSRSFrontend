import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { HttpErrorResponse, HttpResponse } from '@angular/common/http';
import { MatSelectChange } from '@angular/material/select';
import { Subject, of } from 'rxjs';
import { AdminService } from '@gsrs-core/admin/admin.service';
import { HealthInfo } from '@gsrs-core/admin/admin-objects.model';
import { ConfigService } from '@gsrs-core/config';
import { vi } from 'vitest';
import { CacheSummaryComponent } from './cache-summary.component';

describe('CacheSummaryComponent', () => {
  let component: CacheSummaryComponent;
  let fixture: ComponentFixture<CacheSummaryComponent>;
  let adminService: { getEnvironmentHealth: ReturnType<typeof vi.fn<AdminService['getEnvironmentHealth']>> };
  const health: HealthInfo = {
    runtime: { availableProcessors: 0, freeMemory: 0, maxMemory: 0, totalMemory: 0 },
    cacheInfo: { maxCacheElements: 0, maxNotEvictableCacheElements: 0, timeToIdle: 0, timeToLive: 0 },
    databaseInformation: [], epoch: 0, uptime: [], hostname: '', javaVersion: '', runningThreads: 0, threads: 0
  };

  beforeEach(async () => {
    adminService = { getEnvironmentHealth: vi.fn<AdminService['getEnvironmentHealth']>()
      .mockReturnValue(of(new HttpResponse({ body: health }))) };
    await TestBed.configureTestingModule({
      imports: [ HttpClientTestingModule, CacheSummaryComponent ],
      schemas: [ NO_ERRORS_SCHEMA ],
      providers: [
        { provide: AdminService, useValue: adminService },
        { provide: ConfigService, useValue: { configData: { services: [
          { name: 'substances', active: true, hasEntities: true },
          { name: 'products', active: true, hasEntities: true },
          { name: 'inactive', active: false, hasEntities: true }
        ] } } },
      ]
    })
    .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(CacheSummaryComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('lists active entity services and loads the selected service', () => {
    expect(component.services).toEqual(['products', 'substances']);
    expect(adminService.getEnvironmentHealth).toHaveBeenCalledTimes(1);
    expect(adminService.getEnvironmentHealth).toHaveBeenCalledWith('substances');
    component.onServiceSelectionChange(new MatSelectChange(null, 'products'));
    expect(adminService.getEnvironmentHealth).toHaveBeenCalledWith('products');
    expect(component.health).toEqual(health);
    expect(component.isError).toBe(false);
  });

  it('shows errors and clears stale health data when a service fails', () => {
    adminService.getEnvironmentHealth.mockReturnValue(of(new HttpErrorResponse({ status: 503 })));
    component.onServiceSelectionChange(new MatSelectChange(null, 'products'));
    expect(component.isError).toBe(true);
    expect(component.health).toBeNull();
    expect(component.loading).toBe(false);
  });

  it('ignores a previous service response after switching services', () => {
    const previous = new Subject<HttpResponse<HealthInfo> | HttpErrorResponse>();
    adminService.getEnvironmentHealth.mockReturnValueOnce(previous).mockReturnValueOnce(of(new HttpResponse({ body: health })));
    component.onServiceSelectionChange(new MatSelectChange(null, 'products'));
    component.onServiceSelectionChange(new MatSelectChange(null, 'substances'));
    previous.next(new HttpErrorResponse({ status: 503 }));
    expect(component.isError).toBe(false);
    expect(component.health).toEqual(health);
  });
});
