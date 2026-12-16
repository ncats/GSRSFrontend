import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  Input,
  Output,
  EventEmitter,
  ComponentFactoryResolver,
  Inject,
  ViewChild,
} from "@angular/core";
import {
  SubstanceDetail,
  SubstanceName,
  SubstanceSummary,
  SubstanceCode,
  SubstanceRelationship,
  Subunit,
} from "../../substance/substance.model";
import {
  DYNAMIC_COMPONENT_MANIFESTS,
  DynamicComponentManifest,
} from "@gsrs-core/dynamic-component-loader";
import { CardDynamicSectionDirective } from "../card-dynamic-section/card-dynamic-section.directive";
import { UtilsService } from "../../utils/utils.service";
import { SafeUrl } from "@angular/platform-browser";
import { GoogleAnalyticsService } from "@gsrs-core/google-analytics";
import { AuthService } from "@gsrs-core/auth";
import { SubstanceService } from "@gsrs-core/substance/substance.service";
import { StructureService } from "@gsrs-core/structure";
import { SubstanceSummaryDynamicContent } from "./substance-summary-dynamic-content.component";
import { Router, RouterModule } from "@angular/router";
import { Alignment } from "@gsrs-core/utils";
import { take } from "rxjs/operators";
import { OverlayContainer } from "@angular/cdk/overlay";
import { MatDialog } from "@angular/material/dialog";
import { ShowMolfileDialogComponent } from "@gsrs-core/substances-browse/substance-summary-card/show-molfile-dialog/show-molfile-dialog.component";
import { ConfigService } from "@gsrs-core/config";
import { Vocabulary } from "@gsrs-core/controlled-vocabulary";
import join from 'lodash/join';
import { BulkSearchService } from "@gsrs-core/bulk-search/service/bulk-search.service";
import { ListCreateDialogComponent } from "@gsrs-core/substances-browse/list-create-dialog/list-create-dialog.component";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { MatCardModule } from "@angular/material/card";
import { MatChipsModule } from "@angular/material/chips";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatIconModule } from "@angular/material/icon";
import { MatButtonModule } from "@angular/material/button";
import { MatMenuModule } from "@angular/material/menu";
import { MatOptionModule } from "@angular/material/core";
import { MatProgressSpinnerModule } from "@angular/material/progress-spinner";
import { MatSelectModule } from "@angular/material/select";
import { MatTooltipModule } from "@angular/material/tooltip";
import { SequenceAlignmentComponent } from "../sequence-alignment/sequence-alignment.component";
import { SubstanceHierarchyComponent } from "../substance-hierarchy/substance-hierarchy.component";
import { FacetDisplayPipe } from "@gsrs-core/facets-manager/facet-display.pipe";
import { ElementLabelDisplayModule } from "@gsrs-core/utils/element-label-display.module";
import { SubstanceImageDirective } from "@gsrs-core/substance/substance-image.directive";
import { TrackLinkEventDirective } from "@gsrs-core/google-analytics/track-link-event/track-link-event.directive";
import { TakePipe } from "@gsrs-core/utils/take.pipe";
import { NamesDisplayPipe } from "@gsrs-core/utils/names-display-order.pipe";
import { SubstanceStatusPipe } from "@gsrs-core/utils/substance-status.pipe";
import { CodeSystemDisplayPipe } from "@gsrs-core/utils/code-system-display.pipe";

@Component({
  selector: "app-substance-summary-card",
  templateUrl: "./substance-summary-card.component.html",
  styleUrls: ["./substance-summary-card.component.scss"],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    MatCardModule,
    MatChipsModule,
    MatFormFieldModule,
    MatIconModule,
    MatButtonModule,
    MatMenuModule,
    MatOptionModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    MatTooltipModule,
    CardDynamicSectionDirective,
    SequenceAlignmentComponent,
    SubstanceHierarchyComponent,
    FacetDisplayPipe,
    ElementLabelDisplayModule,
    SubstanceImageDirective,
    TrackLinkEventDirective,
    TakePipe,
    NamesDisplayPipe,
    SubstanceStatusPipe,
    CodeSystemDisplayPipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubstanceSummaryCardComponent implements OnInit {
  private privateSubstance: SubstanceSummary;
  @Output() openImage = new EventEmitter<SubstanceSummary>();
  @Input() showAudit: boolean;
  subunits?: Array<Subunit>;
  @ViewChild(CardDynamicSectionDirective, { static: true })
  dynamicContentContainer: CardDynamicSectionDirective;
  @Input() codeSystemNames?: Array<string>;
  @Input() codeSystemVocab?: Vocabulary;
  @Input() searchStrategy?: string = "";
  @Input() userLists?: Array<string>;

  //  @Input() codeSystems?: { [codeSystem: string]: Array<SubstanceCode> };
  alignments?: Array<Alignment>;
  inxightLink = false;
  inxightUrl: string;
  overlayContainer: any;
  rounding = "1.0-2";
  showAll = [];
  privateCodeSystems?: { [codeSystem: string]: Array<SubstanceCode> };
  privateCodeSystemNames?: Array<string>;
  allPrimary = [];
  showLessNames = true;
  showLessCodes = true;
  privateNames?: Array<SubstanceName>;
  nameLoading = true;
  selectedList: string;
  join = join;

  constructor(
    public utilsService: UtilsService,
    public gaService: GoogleAnalyticsService,
    public authService: AuthService,
    private substanceService: SubstanceService,
    private structureService: StructureService,
    private componentFactoryResolver: ComponentFactoryResolver,
    private router: Router,
    private overlayContainerService: OverlayContainer,
    private dialog: MatDialog,
    private configService: ConfigService,
    private bulkSearchService: BulkSearchService,
    @Inject(DYNAMIC_COMPONENT_MANIFESTS)
    private dynamicContentItems: DynamicComponentManifest<any>[],
    private cdr: ChangeDetectorRef,
  ) {}

  // Getters, not fields, so template reads always reflect the current privilege signal.
  get canCreate(): boolean { //meant to allow creating new records
    return this.authService.hasPrivilege('Create');
  }
  get canUpdate(): boolean {
    return this.authService.hasPrivilege('Edit');
  }
  // Saved lists are per user and open to any logged-in user, query users included.
  get isLoggedIn(): boolean {
    return !!this.authService.authState();
  }

  ngOnInit() {
    this.overlayContainer = this.overlayContainerService.getContainerElement();
    if (this.substance.protein) {
      this.subunits = this.substance.protein.subunits;
      this.getAlignments();
    }
    if (this.substance.nucleicAcid) {
      this.subunits = this.substance.nucleicAcid.subunits;
      this.getAlignments();
    }

    if (this.substance.structure && this.substance.structure.formula) {
      this.substance.structure.formula = this.structureService.formatFormula(
        this.substance.structure,
      );
    }
    if (this.substance.approvalID) {
      this.substanceService.hasInxightLink(this.substance.approvalID).subscribe(
        (response) => {
          if (response.total && response.total > 0) {
            this.inxightLink = true;
            this.inxightUrl =
              "https://drugs.ncats.io/drug/" + this.substance.approvalID;
          }
          this.cdr.markForCheck();
        },
        (error) => {},
      );
    } else {
      this.getApprovalID();
    }

    if (
      this.configService.configData &&
      this.configService.configData.molWeightRounding
    ) {
      this.rounding = "1.0-" + this.configService.configData.molWeightRounding;
    }
  }

  @Input()
  set names(name: any) {
    if (typeof name != "undefined") {
      this.privateNames = name;
      this.nameLoading = false;
    }
  }

  get names(): any {
    return this.privateNames;
  }

  openMessageDialog(message: string) {
    const dialogRef = this.dialog.open(ListCreateDialogComponent, {
      width: "400px",
      minWidth: "25%",
      maxWidth: "50%",
      data: { message: message },
    });
    this.overlayContainer.style.zIndex = "1002";

    dialogRef.afterClosed().subscribe((result) => {
      this.overlayContainer.style.zIndex = null;
    });
  }

  getApprovalID() {
    if (!this.substance.approvalID) {
      if (
        this.substance._approvalIDDisplay &&
        this.substance._approvalIDDisplay.length === 10 &&
        this.substance._approvalIDDisplay.indexOf(" ") < 0
      ) {
        this.substance.approvalID = this.substance._approvalIDDisplay;
      }
    }
  }

  @Input()
  set substance(substance: SubstanceSummary) {
    if (substance != null) {
      this.privateSubstance = substance;

      this.loadDynamicContent();
    }
  }

  get substance(): SubstanceSummary {
    return this.privateSubstance;
  }

  @Input()
  set codeSystems(codeSystems: any) {
    if (codeSystems && this.codeSystemNames) {
      this.privateCodeSystems = codeSystems;
      this.formatCodeSystems();
    }
  }

  get codeSystems(): any {
    return this.privateCodeSystems;
  }

  formatCodeSystems() {
    // sort() function in substance-browse isn't working... pushing this as alternative to get all primary codes first
    this.codeSystemNames.forEach((sysName) => {
      const testing = [];
      this.allPrimary[sysName] = "true";
      this.codeSystems[sysName].forEach((code) => {
        if (code.type === "PRIMARY") {
          testing.unshift(code);
        } else {
          this.allPrimary[sysName] = "false";
          testing.push(code);
        }
      });
      this.codeSystems[sysName] = testing;
    });
  }

  openImageModal(): void {
    this.substance.names = this.privateNames;
    this.openImage.emit(this.substance);
  }

  editForm(): void {
    this.router.navigate(["/substances/" + this.substance.uuid + "/edit"]);
  }
  getFasta(id: string, filename: string): void {
    this.substanceService.getFasta(id).subscribe((response) => {
      this.downloadFile(response, filename);
    });
  }

  getMol(id: string, filename: string): void {
    this.structureService.downloadMolfile(id).subscribe((response) => {
      this.downloadFile(response, filename);
    });
  }

  downloadFile(response: any, filename: string): void {
    const dataType = response.type;
    const binaryData = [];
    binaryData.push(response);
    const downloadLink = document.createElement("a");
    downloadLink.href = window.URL.createObjectURL(
      new Blob(binaryData, { type: dataType }),
    );
    downloadLink.setAttribute("download", filename);
    document.body.appendChild(downloadLink);
    downloadLink.click();
  }

  loadDynamicContent(): void {
    const viewContainerRef = this.dynamicContentContainer.viewContainerRef;
    viewContainerRef.clear();
    if (
      this.configService.configData &&
      this.configService.configData.loadedComponents
    ) {
      const dynamicContentItemsFlat = this.dynamicContentItems
        .reduce((acc, val) => acc.concat(val), [])
        .filter((item) => item.componentType === "summary");
      dynamicContentItemsFlat.forEach((dynamicContentItem) => {
        const componentFactory =
          this.componentFactoryResolver.resolveComponentFactory(
            dynamicContentItem.component,
          );
        const componentRef = viewContainerRef.createComponent(componentFactory);
        (<SubstanceSummaryDynamicContent>componentRef.instance).substance =
          this.privateSubstance;
      });
    }
  }

  downloadJson() {
    this.substanceService
      .getSubstanceDetails(this.substance.uuid)
      .pipe(take(1))
      .subscribe((response) => {
        this.downloadFile(
          JSON.stringify(response),
          this.substance.uuid + ".json",
        );
      });
  }

  getAlignments(): void {
    if (this.substance._matchContext) {
      if (this.substance._matchContext.alignments) {
        this.alignments = this.substance._matchContext.alignments;
        this.alignments.forEach((alignment) => {
          this.subunits.forEach((subunit) => {
            if (subunit.uuid === alignment.id) {
              alignment.subunitIndex = subunit.subunitIndex;
            }
          });
        });
      }
    }
  }

  openMolModal() {
    const dialogRef = this.dialog.open(ShowMolfileDialogComponent, {
      minWidth: "40%",
      maxWidth: "90%",
      height: "90%",
      panelClass: "show-molfile-dialog",
      data: { uuid: this.substance.uuid, approval: this.substance.approvalID },
    });
    this.overlayContainer.style.zIndex = "1002";

    dialogRef.afterClosed().subscribe((result) => {
      this.overlayContainer.style.zIndex = null;
    });
  }

  moreThanNumberCount(names, number) {
    if (names.length < number) {
      return false;
    } else {
      return true;
    }
  }

  showMoreLessNames() {
    this.showLessNames = !this.showLessNames;
  }

  showMoreLessCodes() {
    this.showLessCodes = !this.showLessCodes;
  }

  createList() {
    let send = {
      record: this.privateSubstance,
      newList: true,
    };

    const dialogRef = this.dialog.open(ListCreateDialogComponent, {
      minWidth: "25%",
      maxWidth: "100%",
      data: send,
    });
    this.overlayContainer.style.zIndex = "1002";

    dialogRef.afterClosed().subscribe((result) => {
      this.overlayContainer.style.zIndex = null;
    });
  }

  addToList() {
    let exists = false;
    let toPut = "";
    this.bulkSearchService
      .getSingleBulkSearchList(this.selectedList)
      .subscribe((record) => {
        record.lists.forEach((entry) => {
          if (entry.key === this.privateSubstance.uuid) {
            exists = true;
            this.openMessageDialog("Cannot add: Already in list");
          } else {
            //  toPut += entry.key + ", ";
          }
        });
        if (!exists) {
          toPut += this.privateSubstance.uuid;
          this.addCall(toPut);
        }
      });
  }

  addCall(list: string) {
    this.bulkSearchService
      .editKeysBulkSearchLists(this.selectedList, list, "add")
      .subscribe(
        (response) => {
          this.openMessageDialog("Record successfully added");
        },
        (error) => {
          console.log(error);
          this.openMessageDialog("Failed to Add to List: error in console");
        },
      );
  }
}
