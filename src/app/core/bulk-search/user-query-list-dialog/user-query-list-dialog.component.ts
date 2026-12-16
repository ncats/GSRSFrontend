import { Component, OnInit, Inject, DestroyRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatOptionModule } from '@angular/material/core';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSortModule } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BulkSearchService } from '@gsrs-core/bulk-search/service/bulk-search.service';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { Subscription } from 'rxjs';
import { take } from 'rxjs/operators';
import { AdminService } from '@gsrs-core/admin/admin.service';
import { NavigationExtras, Router } from '@angular/router';
import { AuthService } from '@gsrs-core/auth';
import { PageEvent } from '@angular/material/paginator';
import { SubstanceService } from '@gsrs-core/substance';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { ConfigService } from '@gsrs-core/config';
@Component({
    selector: 'app-user-query-list-dialog',
    templateUrl: './user-query-list-dialog.component.html',
    styleUrls: ['./user-query-list-dialog.component.scss'],
    standalone: true,
    imports: [
      CommonModule,
      FormsModule,
      MatDialogModule,
      MatButtonModule,
      MatFormFieldModule,
      MatIconModule,
      MatOptionModule,
      MatPaginatorModule,
      MatProgressSpinnerModule,
      MatSelectModule,
      MatSortModule,
      MatTableModule,
      MatTooltipModule
    ]
})
export class UserQueryListDialogComponent implements OnInit {
  lists: Array<any> = [];
  view = 'all';
  active: any;
  filtered: any;
  activeName: string;
  pagesize = 10;
  page = 0;
  userLists: Array<any>;
  displayedColumns: string[] = ['delete', 'name', 'view'];
  displayedColumns2: string[] = ['delete', 'key', 'name', 'code', 'codeSystem'];
  displayedColumns3: string[] = ['identifier', 'roles', 'action'];

  message = '';
  etag?: string;
  listName?: string;
  listName2?: string;
  showAddButtons = false;
  loading = false;
  status: string;
  loadID: string;
  users = [];
  setUser: string;
  identifier: string;
  etagIDs = [];
  uniqueRecords = [];
  disabled = false;
  loaded = false;
  filename: string;
  importedList: any;
  pastedJson: any;
  viewCreated = false;
  downloadJsonHref: SafeUrl;
  refreshing = false;
  private destroyRef = inject(DestroyRef);

  constructor(
    private bulkSearchService: BulkSearchService,
    public dialogRef: MatDialogRef<UserQueryListDialogComponent>,
    private adminService: AdminService,
    private substanceService: SubstanceService,
    private router: Router,
    private authService: AuthService,
    private sanitizer: DomSanitizer,
    private configService: ConfigService,

    @Inject(MAT_DIALOG_DATA) public data: any
  ) {
    this.view = data.view || 'all';
    this.activeName = data.activeName || null;
    this.etag = data.etag || null;
    this.userLists = data.lists || null;

  }

  // Getter, not a field, so it always reflects the current privilege signal.
  get canManageListsForOthers(): boolean {
    return this.authService.hasPrivilege('Manage Others Lists');
  }

  ngOnInit() {
    this.substanceService.getAllByEtag(this.etag).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(result => {
      if(result.content) {
        result.content.forEach(record => {
          this.etagIDs.push(record.uuid);
        })
      }

    });
    this.authService.checkAuth().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(response => {
      this.setUser = response.identifier;
      this.identifier = response.identifier;
    });
    this.getUserLists();
    if (this.view === 'single') {
      this.useDraft(this.activeName);

    }
  }

  
  viewLists(): void {
    this.getUserLists();
    this.showAddButtons = false;
    this.view = "all";
    this.message ="";
  }

  addList(): void {
    this.refreshing = false;

    let found = false;
    this.lists.forEach(item => {
      if (item === this.listName) {
        found = true;
      }
    });
    if (!found) {
      this.loading = true;
      this.bulkSearchService.saveBulkSearchEtag(null, this.listName, this.etag).pipe(takeUntilDestroyed(this.destroyRef)).subscribe( response => {
        this.loadID = response.id;
        setTimeout(() => {
          
          this.refresh('add');
          }, 100);
        this.message = "Status: sending request";
        this.showAddButtons = true;
      }, error => {
        this.message = "Error: There was a problem adding a new list";
        this.loading = false;

      })
    } else {
      this.message = "Cannot add: This list name is already used";
      this.loading = false;
    }
  }

  checkList(): void {
    this.message ="";
    this.bulkSearchService.getSingleBulkSearchList(this.listName2).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(result => {
      let tosend = [];
      result.lists.forEach(list => {
        tosend.push(list.key);
      })
      if (this.etagIDs.length > 0) {
        this.compareLists(tosend);
      }
      
    });
  }

  compareLists(list: any) {
    this.message ="";
    this.uniqueRecords = this.etagIDs.filter(obj => {
 return list.indexOf(obj) == -1; 
});
    if (this.uniqueRecords.length == 0) {
      this.message = "NOTICE: All records already exist in selected list";
      this.disabled = true;
    } else {
      this.disabled = false;
      this.message = "Add " + this.uniqueRecords.length + " records to list.";
      if (this.uniqueRecords.length < this.etagIDs.length) {
        this.message += " Ignore " + (this.etagIDs.length - this.uniqueRecords.length) + " duplicates";
      }
    }
  }

  appendList(): void {
    this.refreshing = false;

    let found = false;
    this.lists.forEach(item => {
      if (item === this.listName) {
        found = true;
      }
    });
    if (!found) {
      this.loading = true;
      
      this.bulkSearchService.editEtagBulkSearchLists(this.listName2, this.etag, 'add').pipe(takeUntilDestroyed(this.destroyRef)).subscribe( response => {
        this.loadID = response.id;
        setTimeout(() => {
          this.refresh('append');
          }, 100);
        this.message = "Status: sending request";
        this.showAddButtons = true;
      }, error => {
        this.message = "Error: There was a problem adding a new list";
      });
    } else {
      this.message = "Cannot add: This list name is already used";
    }
  
  }

  useUser(name: string) {
    this.refreshing = false;

    this.viewCreated = false;
    this.setUser = null;
    this.loaded = false;
    this.bulkSearchService.getUserBulkSearchLists(name).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(response => {
      this.view = "all";
      this.lists = response.lists;
      this.setUser = name;
    });
  }

  pageChange(pageEvent?: PageEvent): void {
    this.refreshing = false;

    if (pageEvent != null) {

        let eventAction;
        let eventValue;

        if (this.pagesize !== pageEvent.pageSize) {
            eventAction = 'select:page-size';
            eventValue = pageEvent.pageSize;
        } else if (this.page !== pageEvent.pageIndex) {
            eventAction = 'icon-button:page-number';
            eventValue = pageEvent.pageIndex + 1;
        }


        this.page = pageEvent.pageIndex;
        this.pagesize = pageEvent.pageSize;
    }

    this.filtered = [];
    const startIndex = this.page * this.pagesize;
    for (let i = startIndex; i < (startIndex + this.pagesize); i++) {
        if (this.active.lists[i] != null) {
            this.filtered.push(this.active.lists[i]);
        } else {
            break;
        }
    }
  }

  browseView() {
    let navigationExtras: NavigationExtras = {queryParams: {}};
    let user = this.identifier;
      const newtest = this.activeName;
      if(this.setUser && this.setUser != this.identifier){
        user = this.setUser;
      }
      navigationExtras.queryParams = {'facets': 'User List*' + user.replace(/[.]/g, '!.') + ':' + newtest.replace(/^.*[\\\/]/, '') + '.true'};
  
    this.router.navigate(['/browse-substance'], navigationExtras);
    this.dialogRef.close();
  }

  refresh(type: string) {
    this.message ="";
    this.bulkSearchService.getSaveBulkListStatus(this.loadID).pipe(take(1), takeUntilDestroyed(this.destroyRef)).subscribe(response => {

    this.status = response.status;
    this.refreshing = true;
        this.message = "Status: " + this.status;
        if (this.status === 'Completed.') {
          this.loading = false;
          this.refreshing = false;

        } else {
          setTimeout(() => {
          this.refresh(type);
          }, 100);
        }
    }, error => {
        setTimeout(() => {
          this.refresh(type);
          console.log(error);
          }, 1000);
    })
  }
  
  getUserLists(): void {
    this.message ="";
    this.refreshing = false;
    this.bulkSearchService.getBulkSearchLists().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(result => {
      this.bulkSearchService.listEmitter.next(result.lists);
      this.lists = result.lists;
     // this.setUser = null;
    }, error => {
      console.log(error);

      this.message = "Error: Fetching lists failed, see error in console";
      
    });
  }
  deleteList(list: string, active?: string) {
    this.message = '';
    if (confirm("Are you sure you want to delete this list?")){
      if(this.setUser != this.identifier){
        this.bulkSearchService.deleteUserBulkSearchList(list, this.setUser).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(result => {
          this.bulkSearchService.getUserBulkSearchLists(this.setUser).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(response => {
            this.view = "all";
            this.lists = response.lists;
          });
        }, error => {
          console.log(error);
          this.message = "Error: Delete list failed. See browser console";
          
        });
      } else {
      this.bulkSearchService.deleteBulkSearchList(list).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(result => {
        this.getUserLists();
      }, error => {
        console.log(error);
        this.message = "Error: Delete list failed. See browser console";
        
      });
    }
    }
  }

  deleteListEntry(entry: any) {
    let copy = JSON.parse(JSON.stringify(this.active));
    copy.lists = copy.lists.filter(item => {
      return entry.key !== item.key;
    });

    let send = '';
    for (let i = 0; i < copy.lists.length; i++) {
      send += copy.lists[i].key;
      if (i < (copy.lists.length - 1)) {
        send += ',';
      }
    }
    this.message = "";
    let user = null;
    if(this.setUser !== this.identifier){
      user = this.setUser;
    }

    this.bulkSearchService.editKeysBulkSearchLists(this.activeName, entry.key, 'remove', user).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(response => {
      this.active = copy;
      this.filtered = JSON.parse(JSON.stringify(copy.lists)).slice(0, 10);
      this.pagesize = 10;
      this.page = 0;
    }, error => {
      console.log(error);
      this.message = "Error: Failed to delete. See error in console";
    });
  }

  demo() {
    this.bulkSearchService.saveBulkSearchEtag('90e9191d-1a81-4a53-b7ee-560bf9e68109', 'testList', 'f6fe09ff7ae9fab1').pipe(takeUntilDestroyed(this.destroyRef)).subscribe(response => {
    });
  }

  getUsers() {
    this.message ="";
    this.refreshing = false;
    this.viewCreated = false;
    this.loaded = false;
    this.view = 'users';
    this.adminService.getAllUsers().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(response => {
      this.users = response;
    })
  }

  useDraft(draft: any) {
    this.refreshing = false;
    this.viewCreated = false;
    this.message = '';
    this.activeName = draft;
    // Own lists must use the current-user endpoint; the per-user one requires Manage Users.
    const user = this.setUser !== this.identifier ? this.setUser : null;
    this.bulkSearchService.getSingleBulkSearchList(draft, user).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(result => {
      this.active = result;
      this.filtered = JSON.parse(JSON.stringify(result.lists)).slice(0, 10);
      this.pagesize = 10;
      this.page = 0;
      const uri = this.sanitizer.bypassSecurityTrustUrl('data:text/json;charset=UTF-8,' + encodeURIComponent(JSON.stringify(result.lists)));
      this.downloadJsonHref = uri;

      this.view = 'single';
    }, error => {
      this.message = "Error: Fetching list failed. See error in console";
      this.view = 'single';
      this.active = {
        "top": 1000,
        "skip": 0,
        "lists": [
            
        ]
    }
    });
  }

  uploadFile(event) {
    this.refreshing = false;
    this.viewCreated = false;
    if (event.target.files.length !== 1) {
      this.message = 'No file selected';
          this.loaded = false;
    } else {
      const file = event.target.files[0];
      this.filename = file.name;
      const reader = new FileReader();
      reader.onloadend = (e) => {
        const response = reader.result.toString().replace('\t','');
        if (this.jsonValid(response)) {
          const read = JSON.parse(response);
            this.pastedJson = response;
            this.loaded = true;
            this.importedList = response;
            this.message = '';
    
        } else {
          this.message = 'Error: Invalid file format';
          this.loaded = false;
        }
      };
      reader.readAsText(event.target.files[0]);

     // this.uploaded = true;
    }
  }

  useFile() {
    this.loading =true;
    this.refreshing = false;
    this.viewCreated = false;
    if (this.loaded && this.pastedJson) {
        const read = JSON.parse(this.pastedJson);
        if (!read[0]['key']) {
          this.message = 'Error: Invalid JSON format';
          this.loaded = false;
          this.loading =true;
        } else {
          this.loaded = true;
          this.importedList = read;
          const mapped = read.map(x=> x.key).join(',');
          this.bulkSearchService.saveBulkSearch( mapped, this.listName, 'add').pipe(takeUntilDestroyed(this.destroyRef)).subscribe(response => {
            this.getUserLists();
            this.loading = false;
            this.message = "List Successfully Created";
            this.viewCreated = true;
          }, error => {
            this.loading = false;
          })
         // this.pastedJson.forEach()
          this.message = '';
        }
    }
  }

  useCreated() {
    this.view = "single";
    this.viewCreated = false;
    this.refreshing = false;
    this.loaded = false;
    this.useDraft(this.listName);
  }


  checkLoaded() {
    this.loaded = true;
    try {
      JSON.parse(this.pastedJson);
      this.message = '';
  } catch (e) {
    this.message = 'Error: Invalid JSON format in pasted string';
    this.loaded = false;
  }
}


  openInput(): void {
    document.getElementById('fileInput').click();
  }

  jsonValid(file: any): boolean {
    try {
      JSON.parse(file);
    } catch (e) {
      console.log(e);
      return false;
    }
    return true;
  }

  close(){
    this.dialogRef.close();
  }

  openNewTab(id: string): void {
    let url = '';
    // this.dialogRef.close();
     if (this.configService.configData && this.configService.configData.gsrsHomeBaseUrl) {
       url = this.configService.configData.gsrsHomeBaseUrl + '/substances/' + id;
       
     } else {
       const baseUrl = window.location.href.replace(this.router.url, '');
      url = baseUrl + this.router.serializeUrl(
         this.router.createUrlTree(['/substances/' + id])
       );
     }
     window.open(url, '_blank');
 
  }


}
