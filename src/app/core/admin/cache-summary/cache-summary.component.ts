import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, OnDestroy } from '@angular/core';
import { HealthInfo } from '@gsrs-core/admin/admin-objects.model';
import { AdminService } from '@gsrs-core/admin/admin.service';
import { Subscription, take } from 'rxjs';
import moment from 'moment';
import { MatSelectChange } from '@angular/material/select';
import { ConfigService } from '@gsrs-core/config';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import lodashFilter from 'lodash/filter';
import lodashMap from 'lodash/map';

@Component({
    selector: 'app-cache-summary',
    templateUrl: './cache-summary.component.html',
    styleUrls: ['./cache-summary.component.scss'],
    standalone: true,
    imports: [CommonModule, FormsModule, MatCardModule, MatFormFieldModule, MatSelectModule, MatTableModule],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class CacheSummaryComponent implements OnInit, OnDestroy {
  displayedColumns: string[] = ['database', 'driver', 'product', 'latency', 'connected', 'max', 'active', 'usage'];
  health: HealthInfo | null = null;

  sub: Subscription;
  runtime = '';
  currentService: string = 'substances';
  services: Array<string> = [];
  loading = false;
  isError = false;

  constructor(
    private adminService: AdminService,
    private cdr: ChangeDetectorRef,
    private configService: ConfigService
  ) { }

  ngOnInit() {
    const activeServices = lodashFilter(this.configService.configData?.services || [], {
      active: true,
      hasEntities: true
    });
    this.services = lodashMap(activeServices, 'name').sort();
    this.reloadHealth();
  }

  reloadHealth() {
    this.sub?.unsubscribe();
    this.loading = true;
    this.isError = false;
    this.health = null;
    this.runtime = '';
    this.sub = this.adminService.getEnvironmentHealth(this.currentService).pipe(take(1)).subscribe({
      next: response => {
        this.loading = false;
        this.isError = response.status !== 200 || !response.body;
        if (!this.isError) {
          this.health = response.body;
          this.setStart();
        }
        this.cdr.markForCheck();
      },
      error: () => {
        this.loading = false;
        this.isError = true;
        this.cdr.markForCheck();
      }
    });
  }

  setStart() {
    const health = this.health;

    if (!health || !health?.epoch) {
      return;
    }

    if (health.epoch) {
      const date = new Date();
      const duration = moment.duration((( date.getTime() - 0) - health.epoch));
      let timestring = '';
      if ( duration.years() !== 0) {
        timestring += duration.years() + (duration.years() > 1 ? ' years, ' : ' year, ');
      }
      if ( duration.months() !== 0) {
        timestring += duration.months() + (duration.months() > 1 ? ' months, ' : ' month, ');
      }
      if ( duration.days() !== 0) {
        timestring += duration.days() + (duration.days() > 1 ? ' days, ' : ' day, ');
      }
      if ( duration.hours() !== 0) {
        timestring += duration.hours() + (duration.hours() > 1 ? ' hrs, ' : ' hr, ');
      }
      if ( duration.minutes() !== 0) {
        timestring += duration.minutes() + (duration.minutes() > 1 ? ' min, ' : ' min, ');
      }
      if ( duration.seconds() !== 0) {
        timestring += duration.seconds() + (duration.seconds() > 1 ? ' sec' : ' sec');
      } else if (timestring === '') {
        timestring = (( date.getTime() - 0) - health.epoch) + ' ms';
      }
      this.runtime = timestring;
    }
  }

  onServiceSelectionChange(event: MatSelectChange) {
    this.currentService = event.value;
    this.reloadHealth();
  }

  ngOnDestroy() {
    this.sub?.unsubscribe();
  }
}