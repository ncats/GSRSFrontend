import { ChangeDetectionStrategy, Component, inject, input, output, viewChild } from '@angular/core';
import { RouterModule } from '@angular/router';
import { MatMenu, MatMenuModule } from '@angular/material/menu';
import { ConfigService } from '../../config/config.service';
import { NavItem } from '../../config/config.model';
import { buildMailToHref } from '../../config/nav-items.utils';

// Renders NavItems as a mat-menu, nesting a submenu for every item with children.
@Component({
  selector: 'app-nav-menu',
  templateUrl: './nav-menu.component.html',
  standalone: true,
  imports: [RouterModule, MatMenuModule],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class NavMenuComponent {
  readonly items = input.required<Array<NavItem>>();
  readonly menuClass = input('');
  readonly action = output<string>();
  readonly closed = output<void>();
  readonly menu = viewChild.required<MatMenu>('menu');

  private readonly contactEmail = inject(ConfigService).configData?.contactEmail || null;

  mailToHref(item: NavItem): string {
    return buildMailToHref(item, this.contactEmail);
  }
}
