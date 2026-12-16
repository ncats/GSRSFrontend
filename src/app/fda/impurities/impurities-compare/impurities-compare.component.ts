import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, OnDestroy, ViewChild, ElementRef } from '@angular/core';
import { ActivatedRoute, Router, NavigationExtras } from '@angular/router';
import { DomSanitizer, SafeUrl, SafeHtml } from '@angular/platform-browser';
import { MatDialog } from '@angular/material/dialog';
import { CommonModule } from '@angular/common';
import { RouterModule, RouterLink } from '@angular/router';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { FormsModule } from '@angular/forms';
import { MatTabsModule } from '@angular/material/tabs';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { NgxJsonViewerModule } from 'ngx-json-viewer';
import { Subscription } from 'rxjs';
import { Title } from '@angular/platform-browser';
import * as _ from 'lodash';
import moment from 'moment';

/* GSRS Core */
import { AppNotification, NotificationType } from '@gsrs-core/main-notification';
import { AuthService } from '@gsrs-core/auth/auth.service';
import { ConfigService } from '@gsrs-core/config/config.service';
import { UtilsService } from '../../../core/utils/utils.service';
import { LoadingService } from '@gsrs-core/loading';
import { StructureService } from '@gsrs-core/structure';
import { GoogleAnalyticsService } from '@gsrs-core/google-analytics';
import { MainNotificationService } from '@gsrs-core/main-notification';
import { JsonDialogFdaComponent } from '../../json-dialog-fda/json-dialog-fda.component';

/* GSRS Impurities */
import { GeneralService } from '../../service/general.service';
import { ImpuritiesService } from '../service/impurities.service';
import { Impurities, ImpuritiesSolutionTable } from '../model/impurities.model';


// JSON File/Compare Tab
export type JsonDiffType = 'added' | 'removed' | 'changed';

export interface JsonDiffEntry {
  path: string;
  type: JsonDiffType;
  left?: any;
  right?: any;
}

export interface JsonViewLine {
  num: number;
  text: string;                                    // already indented
  path: string;
  status: '' | 'added' | 'removed' | 'changed';
}

export interface JsonValidation {
  state: 'unknown' | 'valid' | 'invalid';
  message: string;
  line?: number;
  column?: number;
  text: string;          // the exact text that was checked
}

@Component({
  selector: 'app-impurities-compare',
  templateUrl: './impurities-compare.component.html',
  styleUrls: ['./impurities-compare.component.scss'],
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    FormsModule,
    MatTabsModule,
    MatCheckboxModule,
    MatCardModule,
    MatIconModule,
    MatTooltipModule,
    MatButtonModule,
    MatTableModule,
    MatFormFieldModule,
    MatInputModule,
    NgxJsonViewerModule,
    RouterLink
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})

export class ImpuritiesCompareComponent implements OnInit, OnDestroy {

  public ELUTION_TYPE_ISOCRATIC = 'ISOCRATIC';
  public ELUTION_TYPE_GRADIENT = 'GRADIENT';

  private _myCanvas: ElementRef;

  public context: CanvasRenderingContext2D;
  public canvasCopy: HTMLCanvasElement;

  dataSource: MatTableDataSource<ImpuritiesSolutionTable>;
  private subscriptions: Array<Subscription> = [];
  displayedColumnsRow: string[][] = [];

  id: string;
  impurities: Impurities;
  substanceName = '';
  isImportFromFile = false;
  selectedImage: string | null = null;

  flagIconSrcPath: string;
  title: string;
  message = '';
  subRelationship: any;
  downloadJsonHref: any;
  jsonFileName: string;

  impuritiesUSP: Impurities;
  impuritiesEP: Impurities;

  // File upload properties
  uspFile: File | null = null;
  epFile: File | null = null;
  uspFileName = '';
  epFileName = '';
  errorMessage = '';
  isFileMode = false; // Track if we're in file upload mode or URL mode

  // JSON File/Compare Tab
  jsonTextA = '';
  jsonTextB = '';
  jsonNameA = '';
  jsonNameB = '';
  jsonCompareError = '';
  jsonDiffs: JsonDiffEntry[] = [];
  jsonCompared = false;
  jsonDiffFilter: 'all' | JsonDiffType = 'all';

  // JSON File/Compare Tab
  optMatchById = true;
  optIgnoreArrayOrder = false;
  optIgnoreKeys = '';

  // JSON File/Compare Tab
  jsonViewModeA: 'edit' | 'tree' = 'edit';
  jsonViewModeB: 'edit' | 'tree' = 'edit';
  jsonParsedA: any = null;
  jsonParsedB: any = null;
  jsonTreeExpanded = true;

  // JSON File/Compare Tab
  jsonViewLinesA: JsonViewLine[] = [];
  jsonViewLinesB: JsonViewLine[] = [];

  readonly JSON_LINE_HEIGHT = 20;     // px; must equal $hl-line-h in the SCSS
  jsonDiffIndex = -1;
  showJsonDiffTable = false;
  jsonSnapshotA = '';                 // editor text at the moment of the last Compare
  jsonSnapshotB = '';

  private hlCache: {
    [k: string]: {
      text: string | null; lines: JsonViewLine[] | null; snap: string | null;
      rows: { num: number; status: string }[]
    }
  } = {
      A: { text: null, lines: null, snap: null, rows: [] },
      B: { text: null, lines: null, snap: null, rows: [] }
    };

  syncScroll = true;
  private lastProgrammatic: { [k: string]: { top: number; left: number } | null } = { A: null, B: null };

  private readonly JSON_UNKNOWN: JsonValidation = { state: 'unknown', message: '', text: '' };
  jsonValidA: JsonValidation = this.JSON_UNKNOWN;
  jsonValidB: JsonValidation = this.JSON_UNKNOWN;

  constructor(
    private sanitizer: DomSanitizer,
    private activatedRoute: ActivatedRoute,
    private router: Router,
    private authService: AuthService,
    private configService: ConfigService,
    private utilsService: UtilsService,
    private structureService: StructureService,
    private loadingService: LoadingService,
    private gaService: GoogleAnalyticsService,
    private mainNotificationService: MainNotificationService,
    private impuritiesService: ImpuritiesService,
    private generalService: GeneralService,
    private titleService: Title,
    private dialog: MatDialog,
    private cdr: ChangeDetectorRef
  ) { }

  @ViewChild('structure_canvas', { static: false }) set myCanvas(content: ElementRef) {
    if (content) {
      this._myCanvas = content;
      this.canvasCopy = <HTMLCanvasElement>this._myCanvas.nativeElement;
      this.context = this.canvasCopy.getContext('2d');
    }
  }

  get canEdit(): boolean {
    return this.authService.hasPrivilege('Edit');
  }

  ngOnInit(): void {
    this.activatedRoute.queryParamMap.subscribe(params => {
      const uspId = params.get('usp');
      const epId = params.get('ep');

      if (uspId && epId) {
        this.isFileMode = false;
        this.loadFromIds(uspId, epId);
      } else {
        this.isFileMode = true;
      }
    });
  }

  /*
  async ngOnInit() {
    this.loadingService.setLoading(true);

    // Check if we have query params (URL mode) or should use file upload mode
    this.activatedRoute.queryParams.subscribe(params => {
      const uspId = params['usp'];
      const epId = params['ep'];

      if (uspId && epId) {
        // URL mode - load from IDs
        this.isFileMode = false;
        this.getImpurities(uspId, 'USP');
        this.getImpurities(epId, 'EP');
      } else {
        // File upload mode
        this.isFileMode = true;
      }
    });

    this.loadingService.setLoading(false);
  }
   */

  ngOnDestroy(): void {
    this.subscriptions.forEach(subscription => {
      if (subscription) {
        subscription.unsubscribe();
      }
    });
  }

  private async loadFromIds(uspId: string, epId: string): Promise<void> {
    this.loadingService.setLoading(true);
    this.jsonCompareError = '';
    try {
      const [usp, ep] = await Promise.all([
        this.getImpurities(uspId, 'USP'),
        this.getImpurities(epId, 'EP'),
      ]);

      this.setJson('A', this.toPrettyText(usp), `USP ${uspId}`);
      this.setJson('B', this.toPrettyText(ep), `EP ${epId}`);
    } catch (err) {
      console.error(err);
      this.jsonCompareError = 'Failed to load impurities from the database.';
    } finally {
      this.loadingService.setLoading(false);
      this.cdr.markForCheck();
    }
  }

  /** DB result may be an object or already a JSON string. */
  private toPrettyText(data: unknown): string {
    if (typeof data === 'string') {
      const pretty = this.prettyJson(data);
      return pretty.valid ? pretty.text : data;
    }
    return JSON.stringify(data ?? null, null, 2);
  }

  // File upload handlers
  onFileSelected(event: Event, type: 'usp' | 'ep'): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      const file = input.files[0];

      // Validate JSON file
      if (!file.name.endsWith('.json')) {
        this.errorMessage = 'Please select a valid JSON file';
        this.cdr.markForCheck();
        return;
      }

      if (type === 'usp') {
        this.uspFile = file;
        this.uspFileName = file.name;
      } else {
        this.epFile = file;
        this.epFileName = file.name;
      }

      this.errorMessage = '';
      this.cdr.markForCheck();
    }
  }

  compareFiles(): void {
    if (!this.uspFile || !this.epFile) {
      this.errorMessage = 'Please select both USP and EP JSON files';
      this.cdr.markForCheck();
      return;
    }

    this.loadingService.setLoading(true);
    this.errorMessage = '';

    // Read USP file
    const uspReader = new FileReader();
    uspReader.onload = (e) => {
      try {
        this.impuritiesUSP = JSON.parse(e.target?.result as string);
        console.log("Loaded USP JSON from file:", this.impuritiesUSP);

        // Get substance details for USP
        if (this.impuritiesUSP.impuritiesSubstanceList && this.impuritiesUSP.impuritiesSubstanceList.length > 0) {
          this.getSubstanceDetailsbySubstanceUuid(this.impuritiesUSP);
        }

        // Read EP file
        const epReader = new FileReader();
        epReader.onload = (e2) => {
          try {
            this.impuritiesEP = JSON.parse(e2.target?.result as string);
            console.log("Loaded EP JSON from file:", this.impuritiesEP);

            // Get substance details for EP
            if (this.impuritiesEP.impuritiesSubstanceList && this.impuritiesEP.impuritiesSubstanceList.length > 0) {
              this.getSubstanceDetailsbySubstanceUuid(this.impuritiesEP);
            }

            this.loadingService.setLoading(false);
            this.cdr.markForCheck();
          } catch (error) {
            this.errorMessage = 'Error parsing EP JSON file. Please ensure it is valid JSON.';
            console.error('EP JSON parse error:', error);
            this.loadingService.setLoading(false);
            this.cdr.markForCheck();
          }
        };
        epReader.onerror = () => {
          this.errorMessage = 'Error reading EP file';
          this.loadingService.setLoading(false);
          this.cdr.markForCheck();
        };
        epReader.readAsText(this.epFile!);

      } catch (error) {
        this.errorMessage = 'Error parsing USP JSON file. Please ensure it is valid JSON.';
        console.error('USP JSON parse error:', error);
        this.loadingService.setLoading(false);
        this.cdr.markForCheck();
      }
    };
    uspReader.onerror = () => {
      this.errorMessage = 'Error reading USP file';
      this.loadingService.setLoading(false);
      this.cdr.markForCheck();
    };
    uspReader.readAsText(this.uspFile);
  }

  clearComparison(): void {
    this.uspFile = null;
    this.epFile = null;
    this.uspFileName = '';
    this.epFileName = '';
    this.impuritiesUSP = null;
    this.impuritiesEP = null;
    this.errorMessage = '';
    this.cdr.markForCheck();
  }

  /*
  getImpurities(id: string, source: string): void {
    const getImpuritiesSubscribe = this.impuritiesService.getImpuritiesDetails(id).subscribe(response => {
      if (response) {
        this.impurities = response;
        console.log("Get Impurities JSON: " + JSON.stringify(this.impurities));

        if (Object.keys(this.impurities).length > 0) {
          if (source) {
            if (source === 'USP') {
              this.impuritiesUSP = response;
              if (this.impuritiesUSP.impuritiesSubstanceList && this.impuritiesUSP.impuritiesSubstanceList.length > 0) {
                this.getSubstanceDetailsbySubstanceUuid(this.impuritiesUSP);
              }
            } else if (source === 'EP') {
              this.impuritiesEP = response;
              if (this.impuritiesEP.impuritiesSubstanceList && this.impuritiesEP.impuritiesSubstanceList.length > 0) {
                this.getSubstanceDetailsbySubstanceUuid(this.impuritiesEP);
              }
            }
          }
        }
      }
      this.cdr.markForCheck();
    }, error => {
      this.handleSubstanceRetrivalError();
    });
    this.subscriptions.push(getImpuritiesSubscribe);
  }
  */

  getImpurities(id: string, source: string): Promise<unknown> {
    return new Promise((resolve, reject) => {
      const getImpuritiesSubscribe = this.impuritiesService
        .getImpuritiesDetails(id)
        .subscribe(
          response => {
            if (response) {
              // Snapshot before getSubstanceDetailsbySubstanceUuid can modify the object
              const snapshot = structuredClone(response);

              this.impurities = response;
              console.log('Get Impurities JSON: ' + JSON.stringify(this.impurities));

              if (Object.keys(this.impurities).length > 0 && source) {
                if (source === 'USP') {
                  this.impuritiesUSP = response;
                  if (this.impuritiesUSP.impuritiesSubstanceList?.length > 0) {
                    this.getSubstanceDetailsbySubstanceUuid(this.impuritiesUSP);
                  }
                } else if (source === 'EP') {
                  this.impuritiesEP = response;
                  if (this.impuritiesEP.impuritiesSubstanceList?.length > 0) {
                    this.getSubstanceDetailsbySubstanceUuid(this.impuritiesEP);
                  }
                }
              }
              resolve(snapshot);
            } else {
              resolve(null);   // empty response; toPrettyText will flag it
            }
            this.cdr.markForCheck();
          },
          error => {
            this.handleSubstanceRetrivalError();
            reject(error);
          }
        );

      this.subscriptions.push(getImpuritiesSubscribe);
    });
  }

  getSubstanceDetailsbySubstanceUuid(impurities: Impurities): void {
    impurities.impuritiesSubstanceList.forEach((elementRel, indexRel) => {
      if (elementRel.substanceUuid) {
        const impSubNameSubscription = this.generalService.getSubstanceBySubstanceUuid(elementRel.substanceUuid).subscribe(
          substance => {
            if (substance) {
              elementRel.substanceName = substance._name;
              elementRel.approvalID = substance.approvalID;
            }
            this.cdr.markForCheck();
          });
        this.subscriptions.push(impSubNameSubscription);
      }
    });
  }

  private handleSubstanceRetrivalError(): void {
    this.loadingService.setLoading(false);
    const notification: AppNotification = {
      message: 'The web address above is incorrect. You\'re being forwarded to Browse Substances',
      type: NotificationType.error,
      milisecondsToShow: 4000
    };
    this.mainNotificationService.setNotification(notification);
    setTimeout(() => {
      this.router.navigate(['/browse-substance']);
    }, 5000);
  }

  formatDate(timestamp: number): string {
    if (!timestamp) return 'Not specified';
    return moment(timestamp).format('YYYY-MM-DD HH:mm:ss');
  }

  getValue(value: any): string {
    if (value === null || value === undefined || value === '') {
      return 'Not specified';
    }
    return String(value);
  }

  hasItems(arr: any[]): boolean {
    return arr && arr.length > 0;
  }

  getAllTests(substance: any): any[] {
    if (!substance || !substance.impuritiesTestList) {
      return [];
    }
    return substance.impuritiesTestList;
  }

  getSolutionTables(testInfo: any): any[] {
    if (!testInfo || !testInfo.impuritiesSolutionTableList) {
      return [];
    }
    return testInfo.impuritiesSolutionTableList;
  }

  // Get solution table IDs as comma-separated string
  getSolutionTableIds(testInfo: any): string {
    const tables = this.getSolutionTables(testInfo);
    if (tables.length === 0) return '';
    return tables.map(s => s.id).join(', ');
  }

  // Get analysis list
  getAnalysisList(testInfo: any): any[] {
    if (!testInfo || !testInfo.impuritiesAnalysisList) {
      return [];
    }
    return testInfo.impuritiesAnalysisList;
  }

  // Get unspecified impurities for a substance and test index
  getUnspecifiedImpurities(substance: any, testIdx: number): any[] {
    if (!substance || !substance.impuritiesTestList || !substance.impuritiesTestList[testIdx]) {
      return [];
    }
    const test = substance.impuritiesTestList[testIdx];
    return test.impuritiesUnspecifiedList || [];
  }

  // Get residual solvents
  getResidualSolvents(impurities: any): any[] {
    if (!impurities || !impurities.impuritiesSubstanceList || impurities.impuritiesSubstanceList.length === 0) {
      return [];
    }
    return impurities.impuritiesSubstanceList[0]?.impuritiesResidualSolventsTestList || [];
  }

  // Get specific tests
  getSpecificTests(impurities: any): any[] {
    if (!impurities || !impurities.impuritiesSubstanceList || impurities.impuritiesSubstanceList.length === 0) {
      return [];
    }
    return impurities.impuritiesSubstanceList[0]?.impuritiesSpecificTestList || [];
  }

  // Helper method to get identity criteria value
  getIdentityCriteriaValue(criteriaList: any[], type: string): string {
    if (!criteriaList || criteriaList.length === 0) return '-';
    const criteria = criteriaList.find(c => c.identityCriteriaType === type);
    return criteria && criteria.amountValue ? String(criteria.amountValue) : '-';
  }

  // Helper method to format impurity limit
  formatImpurityLimit(detail: any): string {
    if (!detail) return 'Not specified';
    const parts: string[] = [];
    if (detail.limitType) parts.push(detail.limitType);
    if (detail.limitValue) parts.push(detail.limitValue);
    if (detail.unit) parts.push(detail.unit);
    return parts.length > 0 ? parts.join(' ') : 'Not specified';
  }

  /***************************************************************************** */
  // JSON Compare Tab
  /***************************************************************************** */

  /** Load a selected file's text into side A or B. */
  onJsonFileSelected(event: Event, side: 'A' | 'B'): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) { return; }

    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result ?? '');
      const pretty = this.prettyJson(raw);
      const text = pretty.valid ? pretty.text : raw;

      if (side === 'A') {
        this.jsonTextA = text;
        this.jsonNameA = file.name;
      } else {
        this.jsonTextB = text;
        this.jsonNameB = file.name;
      }
      this.jsonCompareError = pretty.valid ? '' : `${file.name} is not valid JSON: ${pretty.error}`;
      this.cdr.markForCheck();
    };
    reader.onerror = () => {
      this.jsonCompareError = `Error reading file "${file.name}".`;
      this.cdr.markForCheck();
    };
    reader.readAsText(file);
    input.value = '';
  }

  /** Parse both inputs and compute the differences. */
  compareJson(): void {
    this.jsonCompareError = '';
    this.jsonDiffs = [];
    this.jsonCompared = false;

    if (!this.jsonTextA.trim() || !this.jsonTextB.trim()) {
      this.jsonCompareError = 'Please provide both JSON A and JSON B (select a file or paste text).';
      this.cdr.markForCheck();
      return;
    }

    let a: any;
    let b: any;
    try {
      a = JSON.parse(this.jsonTextA);
    } catch (e) {
      this.jsonCompareError = 'JSON A is not valid JSON: ' + (e as Error).message;
      this.cdr.markForCheck();
      return;
    }
    try {
      b = JSON.parse(this.jsonTextB);
    } catch (e) {
      this.jsonCompareError = 'JSON B is not valid JSON: ' + (e as Error).message;
      this.cdr.markForCheck();
      return;
    }

    const ignore = new Set(
      this.optIgnoreKeys.split(',').map(k => k.trim()).filter(k => k.length > 0)
    );

    const out: JsonDiffEntry[] = [];
    this.diffValues(a, b, '$', out, ignore);

    this.jsonDiffs = out;
    this.refreshJsonViews(a, b);

    this.jsonCompared = true;
    this.jsonDiffFilter = 'all';
    this.cdr.markForCheck();
  }

  clearJsonCompare(): void {
    this.jsonViewModeA = 'edit'; this.jsonViewModeB = 'edit';
    this.jsonParsedA = null; this.jsonParsedB = null;

    this.jsonTextA = '';
    this.jsonTextB = '';
    this.jsonNameA = '';
    this.jsonNameB = '';
    this.jsonCompareError = '';
    this.jsonDiffs = [];
    this.jsonCompared = false;
    this.jsonDiffFilter = 'all';
    this.cdr.markForCheck();
  }

  swapJson(): void {
    [this.jsonTextA, this.jsonTextB] = [this.jsonTextB, this.jsonTextA];
    [this.jsonNameA, this.jsonNameB] = [this.jsonNameB, this.jsonNameA];
    if (this.jsonCompared) {
      this.compareJson();
    } else {
      this.cdr.markForCheck();
    }
  }

  get filteredJsonDiffs(): JsonDiffEntry[] {
    return this.jsonDiffFilter === 'all'
      ? this.jsonDiffs
      : this.jsonDiffs.filter(d => d.type === this.jsonDiffFilter);
  }

  jsonDiffCount(type: JsonDiffType): number {
    return this.jsonDiffs.filter(d => d.type === type).length;
  }

  setJsonDiffFilter(f: 'all' | JsonDiffType): void {
    this.jsonDiffFilter = f;
    this.cdr.markForCheck();
  }

  /** Display helper for values in the diff table. */
  formatDiffValue(value: any): string {
    if (value === undefined) { return ''; }
    if (typeof value === 'string') { return JSON.stringify(value); }
    return JSON.stringify(value, null, 2);
  }

  downloadJsonDiff(): void {
    const report = {
      generatedOn: new Date().toISOString(),
      sourceA: this.jsonNameA || 'pasted text A',
      sourceB: this.jsonNameB || 'pasted text B',
      options: {
        matchArrayItemsById: this.optMatchById,
        ignoreArrayOrder: this.optIgnoreArrayOrder,
        ignoreKeys: this.optIgnoreKeys
      },
      differenceCount: this.jsonDiffs.length,
      differences: this.jsonDiffs
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'json-diff-report.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  private jsonType(v: any): 'null' | 'array' | 'object' | 'string' | 'number' | 'boolean' | 'undefined' {
    if (v === null) { return 'null'; }
    if (Array.isArray(v)) { return 'array'; }
    return typeof v as any;
  }

  private childPath(path: string, key: string): string {
    return /^[A-Za-z_$][\w$]*$/.test(key) ? `${path}.${key}` : `${path}[${JSON.stringify(key)}]`;
  }

  private diffValues(left: any, right: any, path: string, out: JsonDiffEntry[], ignore: Set<string>): void {
    const lt = this.jsonType(left);
    const rt = this.jsonType(right);

    if (lt !== rt) {
      out.push({ path, type: 'changed', left, right });
      return;
    }

    if (lt === 'object') {
      const keys = [...Object.keys(left)];
      Object.keys(right).forEach(k => { if (!keys.includes(k)) { keys.push(k); } });

      for (const key of keys) {
        if (ignore.has(key)) { continue; }
        const p = this.childPath(path, key);
        const inL = Object.prototype.hasOwnProperty.call(left, key);
        const inR = Object.prototype.hasOwnProperty.call(right, key);
        if (inL && !inR) {
          out.push({ path: p, type: 'removed', left: left[key] });
        } else if (!inL && inR) {
          out.push({ path: p, type: 'added', right: right[key] });
        } else {
          this.diffValues(left[key], right[key], p, out, ignore);
        }
      }
    } else if (lt === 'array') {
      this.diffArrays(left, right, path, out, ignore);
    } else if (left !== right) {
      out.push({ path, type: 'changed', left, right });
    }
  }

  private diffArrays(left: any[], right: any[], path: string, out: JsonDiffEntry[], ignore: Set<string>): void {
    // 1) Ignore order: pair up deeply-equal items, report the leftovers
    if (this.optIgnoreArrayOrder) {
      const remaining = right.map((item, i) => ({ item, i }));
      const leftover: { item: any; i: number }[] = [];

      left.forEach((l, i) => {
        const idx = remaining.findIndex(r =>
          _.isEqual(this.stripIgnored(l, ignore), this.stripIgnored(r.item, ignore)));
        if (idx >= 0) { remaining.splice(idx, 1); } else { leftover.push({ item: l, i }); }
      });

      leftover.forEach(l => out.push({ path: `${path}[${l.i}]`, type: 'removed', left: l.item }));
      remaining.forEach(r => out.push({ path: `${path}[${r.i}]`, type: 'added', right: r.item }));
      return;
    }

    // 2) Match objects by "id" when every item has a unique id
    if (this.optMatchById && this.canMatchById(left) && this.canMatchById(right)) {
      const rMap = new Map<any, any>(right.map(r => [r.id, r]));
      const lIds = new Set(left.map(l => l.id));

      left.forEach(l => {
        const p = `${path}[id=${l.id}]`;
        if (rMap.has(l.id)) {
          this.diffValues(l, rMap.get(l.id), p, out, ignore);
        } else {
          out.push({ path: p, type: 'removed', left: l });
        }
      });
      right.forEach(r => {
        if (!lIds.has(r.id)) {
          out.push({ path: `${path}[id=${r.id}]`, type: 'added', right: r });
        }
      });
      return;
    }

    // 3) Default: compare by index
    const max = Math.max(left.length, right.length);
    for (let i = 0; i < max; i++) {
      const p = `${path}[${i}]`;
      if (i >= right.length) {
        out.push({ path: p, type: 'removed', left: left[i] });
      } else if (i >= left.length) {
        out.push({ path: p, type: 'added', right: right[i] });
      } else {
        this.diffValues(left[i], right[i], p, out, ignore);
      }
    }
  }

  /** True when every element is a plain object with a unique, non-null id. */
  private canMatchById(arr: any[]): boolean {
    if (arr.length === 0) { return false; }
    const ids = new Set<any>();
    for (const item of arr) {
      if (this.jsonType(item) !== 'object' || item.id === null || item.id === undefined) { return false; }
      if (ids.has(item.id)) { return false; }
      ids.add(item.id);
    }
    return true;
  }

  /** Deep copy with ignored keys removed (used for order-insensitive equality). */
  private stripIgnored(value: any, ignore: Set<string>): any {
    if (Array.isArray(value)) { return value.map(v => this.stripIgnored(v, ignore)); }
    if (value && typeof value === 'object') {
      const o: any = {};
      Object.keys(value).forEach(k => { if (!ignore.has(k)) { o[k] = this.stripIgnored(value[k], ignore); } });
      return o;
    }
    return value;
  }

  private prettyJson(text: string): { text: string; valid: boolean; error?: string } {
    if (!text || !text.trim()) { return { text, valid: true }; }
    try {
      return { text: JSON.stringify(JSON.parse(text), null, 2), valid: true };
    } catch (e) {
      return { text, valid: false, error: (e as Error).message };
    }
  }

  formatJson(side: 'A' | 'B', silent = false): void {
    const src = side === 'A' ? this.jsonTextA : this.jsonTextB;
    const result = this.prettyJson(src);

    if (result.valid) {
      if (side === 'A') { this.jsonTextA = result.text; } else { this.jsonTextB = result.text; }
      if (!silent) { this.jsonCompareError = ''; }
    } else if (!silent) {
      this.jsonCompareError = `JSON ${side} is not valid JSON: ${result.error}`;
    }
    this.cdr.markForCheck();
  }

  onJsonPaste(side: 'A' | 'B'): void {
    setTimeout(() => this.formatJson(side, true), 0);
  }

  toggleJsonView(side: 'A' | 'B'): void {
    const mode = side === 'A' ? this.jsonViewModeA : this.jsonViewModeB;

    if (mode === 'tree') {            // go back to editing
      if (side === 'A') { this.jsonViewModeA = 'edit'; } else { this.jsonViewModeB = 'edit'; }
      this.cdr.markForCheck();
      return;
    }

    // go to tree: the text must be valid JSON
    const text = side === 'A' ? this.jsonTextA : this.jsonTextB;
    try {
      const parsed = JSON.parse(text);
      if (side === 'A') { this.jsonParsedA = parsed; this.jsonViewModeA = 'tree'; }
      else { this.jsonParsedB = parsed; this.jsonViewModeB = 'tree'; }
      this.jsonCompareError = '';
    } catch (e) {
      this.jsonCompareError = `JSON ${side} is not valid JSON: ${(e as Error).message}`;
    }
    this.cdr.markForCheck();
  }

  toggleJsonTreeExpanded(): void {
    this.jsonTreeExpanded = !this.jsonTreeExpanded;
    this.cdr.markForCheck();
  }

  /** True for objects and arrays, which are shown with the tree viewer in the diff table. */
  isJsonComplex(v: any): boolean {
    return v !== null && typeof v === 'object';
  }

  /** Call at the end of compareJson(), right after `this.jsonDiffs = out;` */
  private refreshJsonViews(a: any, b: any): void {
    this.jsonViewLinesA = this.buildViewLines(a, b, 'A');
    this.jsonViewLinesB = this.buildViewLines(b, a, 'B');
    this.jsonSnapshotA = this.jsonTextA;      // compareJson() has already pretty-printed both texts
    this.jsonSnapshotB = this.jsonTextB;
    this.jsonDiffIndex = -1;
  }

  private buildViewLines(self: any, other: any, side: 'A' | 'B'): JsonViewLine[] {
    // path -> status for this side ('added' exists only in B, 'removed' only in A)
    const statusByPath = new Map<string, JsonDiffType>();
    for (const d of this.jsonDiffs) {
      if (side === 'A' && d.type === 'added') { continue; }
      if (side === 'B' && d.type === 'removed') { continue; }
      statusByPath.set(d.path, d.type);
    }

    const lines: JsonViewLine[] = [];
    const push = (text: string, path: string, status: JsonViewLine['status']) =>
      lines.push({ num: lines.length + 1, text, path, status });

    const walk = (
      val: any, oth: any, path: string, key: string | null,
      comma: boolean, level: number, inherited: JsonViewLine['status']
    ): void => {
      const status = inherited || (statusByPath.get(path) ?? '');
      const pad = '  '.repeat(level);
      const prefix = pad + (key !== null ? JSON.stringify(key) + ': ' : '');
      const tail = comma ? ',' : '';
      const t = this.jsonType(val);

      if (t === 'object') {
        const keys = Object.keys(val);
        if (keys.length === 0) { push(prefix + '{}' + tail, path, status); return; }
        push(prefix + '{', path, status);
        keys.forEach((k, i) => {
          const othChild = this.jsonType(oth) === 'object' ? oth[k] : undefined;
          walk(val[k], othChild, this.childPath(path, k), k, i < keys.length - 1, level + 1, status);
        });
        push(pad + '}' + tail, path + '#end', status);
      } else if (t === 'array') {
        if (val.length === 0) { push(prefix + '[]' + tail, path, status); return; }
        // must mirror the rules in diffArrays()
        const useId = this.optMatchById && !this.optIgnoreArrayOrder &&
          this.jsonType(oth) === 'array' && this.canMatchById(val) && this.canMatchById(oth);
        push(prefix + '[', path, status);
        val.forEach((item: any, i: number) => {
          const seg = useId ? `[id=${item.id}]` : `[${i}]`;
          const othItem = this.jsonType(oth) === 'array'
            ? (useId ? oth.find((o: any) => o.id === item.id) : oth[i])
            : undefined;
          walk(item, othItem, path + seg, null, i < val.length - 1, level + 1, status);
        });
        push(pad + ']' + tail, path + '#end', status);
      } else {
        push(prefix + JSON.stringify(val) + tail, path, status);
      }
    };

    walk(self, other, '$', null, false, 0, '');
    return lines;
  }

  /** Clicking a row in the changes table scrolls both panes to that line. */
  scrollToDiff(d: JsonDiffEntry): void {
    if (this.jsonHighlightStale) { return; }
    this.jsonDiffIndex = this.filteredJsonDiffs.indexOf(d);

    const go = (side: 'A' | 'B', lines: JsonViewLine[]) => {
      const l = lines.find(x => x.path === d.path);
      if (l) { this.setEditorScroll(side, Math.max(0, (l.num - 4) * this.JSON_LINE_HEIGHT), 0); }
    };

    go('A', this.jsonViewLinesA);
    go('B', this.jsonViewLinesB);
    this.cdr.markForCheck();
  }

  /** One row per text line (for the gutter and the colour bands). Cached, so it is cheap in a template. */
  hlRows(side: 'A' | 'B'): { num: number; status: string }[] {
    const text = side === 'A' ? this.jsonTextA : this.jsonTextB;
    const lines = side === 'A' ? this.jsonViewLinesA : this.jsonViewLinesB;
    const snap = side === 'A' ? this.jsonSnapshotA : this.jsonSnapshotB;
    const c = this.hlCache[side];
    if (c.text !== text || c.lines !== lines || c.snap !== snap) {
      const n = text ? text.split('\n').length : 1;
      // only colour lines when the text is exactly what was compared
      const useStatus = text === snap && lines.length === n;
      c.rows = Array.from({ length: n }, (_, i) => ({ num: i + 1, status: useStatus ? lines[i].status : '' }));
      c.text = text; c.lines = lines; c.snap = snap;
    }
    return c.rows;
  }

  /** True when the text was edited after the last Compare, so the colours would be wrong. */
  get jsonHighlightStale(): boolean {
    return this.jsonCompared &&
      (this.jsonTextA !== this.jsonSnapshotA || this.jsonTextB !== this.jsonSnapshotB);
  }

  goToDiff(step: 1 | -1): void {
    const list = this.filteredJsonDiffs;
    if (!list.length) { return; }
    if (this.jsonDiffIndex < 0 || this.jsonDiffIndex >= list.length) {
      this.jsonDiffIndex = step === 1 ? 0 : list.length - 1;
    } else {
      this.jsonDiffIndex = (this.jsonDiffIndex + step + list.length) % list.length;
    }
    this.scrollToDiff(list[this.jsonDiffIndex]);
  }

  private editorEl(side: 'A' | 'B'): HTMLTextAreaElement | null {
    return document.getElementById('hl-ta-' + side) as HTMLTextAreaElement | null;
  }

  /** Scroll one editor from code, and remember it so its scroll event is not echoed back. */
  private setEditorScroll(side: 'A' | 'B', top: number, left: number): void {
    const ta = this.editorEl(side);
    if (!ta) { return; }
    const beforeTop = ta.scrollTop, beforeLeft = ta.scrollLeft;
    if (beforeTop === top && beforeLeft === left) { return; }
    ta.scrollTop = top;
    ta.scrollLeft = left;
    // read back: the browser clamps to the maximum scroll position
    if (ta.scrollTop !== beforeTop || ta.scrollLeft !== beforeLeft) {
      this.lastProgrammatic[side] = { top: ta.scrollTop, left: ta.scrollLeft };
    }
  }

  onJsonScroll(side: 'A' | 'B', ta: HTMLTextAreaElement, bd: HTMLElement, gt: HTMLElement): void {
    // keep the colour bands and line numbers aligned with the text
    bd.scrollTop = ta.scrollTop;
    gt.scrollTop = ta.scrollTop;

    // if this scroll was caused by our own setEditorScroll(), do not forward it
    const lp = this.lastProgrammatic[side];
    if (lp && lp.top === ta.scrollTop && lp.left === ta.scrollLeft) {
      this.lastProgrammatic[side] = null;
      return;
    }
    if (!this.syncScroll) { return; }
    this.setEditorScroll(side === 'A' ? 'B' : 'A', ta.scrollTop, ta.scrollLeft);
  }

  onSyncToggled(): void {
    if (!this.syncScroll) { return; }
    const a = this.editorEl('A');
    if (a) { this.setEditorScroll('B', a.scrollTop, a.scrollLeft); }   // line B up with A straight away
  }

  /** The stored result, but only while the editor still holds the text that was checked. */
  validationFor(side: 'A' | 'B'): JsonValidation {
    const v = side === 'A' ? this.jsonValidA : this.jsonValidB;
    const text = side === 'A' ? this.jsonTextA : this.jsonTextB;
    return v.state !== 'unknown' && v.text === text ? v : this.JSON_UNKNOWN;
  }

  private validateText(text: string): JsonValidation {
    if (!text || !text.trim()) {
      return { state: 'invalid', message: 'The editor is empty. Paste JSON or select a file.', text };
    }
    try {
      JSON.parse(text);
      return { state: 'valid', message: 'Valid JSON', text };
    } catch (e) {
      const msg = (e as Error).message;
      let line: number | undefined;
      let column: number | undefined;

      // Chrome (new) and Firefox: "... line 5 column 3 ..."
      const lc = /line (\d+) column (\d+)/i.exec(msg);
      if (lc) {
        line = +lc[1];
        column = +lc[2];
      } else {
        // Chrome (older): "... at position 123"
        const pos = /position (\d+)/i.exec(msg);
        if (pos) {
          const p = +pos[1];
          line = text.slice(0, p).split('\n').length;
          column = p - text.lastIndexOf('\n', p - 1);
        }
      }
      return { state: 'invalid', message: msg, line, column, text };
    }
  }

  validateJson(side: 'A' | 'B', reveal = true): JsonValidation {
    const text = side === 'A' ? this.jsonTextA : this.jsonTextB;
    const v = this.validateText(text);
    if (side === 'A') { this.jsonValidA = v; } else { this.jsonValidB = v; }
    if (reveal && v.state === 'invalid' && v.line) { this.revealJsonError(side, text, v); }
    this.cdr.markForCheck();
    return v;
  }

  /** Validates only the editors that contain text. */
  validateBoth(): void {
    const results: { side: 'A' | 'B'; v: JsonValidation }[] = [];
    if (this.jsonTextA.trim()) { results.push({ side: 'A', v: this.validateJson('A', false) }); }
    if (this.jsonTextB.trim()) { results.push({ side: 'B', v: this.validateJson('B', false) }); }

    const bad = results.find(r => r.v.state === 'invalid' && r.v.line);
    if (bad) {
      this.revealJsonError(bad.side, bad.side === 'A' ? this.jsonTextA : this.jsonTextB, bad.v);
    }
  }

  private revealJsonError(side: 'A' | 'B', text: string, v: JsonValidation): void {
    const mode = side === 'A' ? this.jsonViewModeA : this.jsonViewModeB;
    if (mode !== 'edit') { return; }
    setTimeout(() => {
      const ta = this.editorEl(side);
      if (!ta) { return; }
      const lines = text.split('\n');
      let offset = 0;
      for (let i = 0; i < (v.line! - 1) && i < lines.length; i++) { offset += lines[i].length + 1; }
      const pos = Math.min(text.length, offset + Math.max(0, (v.column ?? 1) - 1));
      ta.focus();
      ta.setSelectionRange(pos, Math.min(text.length, pos + 1));
      this.setEditorScroll(side, Math.max(0, (v.line! - 4) * this.JSON_LINE_HEIGHT), ta.scrollLeft);
    });
  }

  splitAdditionalReq(text?: string | null): string[] {
    if (!text?.trim()) return [];
    return text.split(/;\s*(?=USP\s)/).map(s => s.trim()).filter(Boolean);
  }

  private setJson(side: 'A' | 'B', text: string, name = ''): void {
    if (side === 'A') {
      this.jsonTextA = text;
      this.jsonNameA = name;
    } else {
      this.jsonTextB = text;
      this.jsonNameB = name;
    }
  }
}
