import { collageArtOf, collageVersionForWrite } from "./collageArt";
import { selectedByteFields } from "./collageRefresh";
export { collageArtOf, previewFocusOf, webPicture } from "./collageArt";
import { moderatorEmail, moderatorUid } from "./staffParams";
import { forgetPushToken, langOf, readRegistration, readTokenOnly, realPushSender, registerPushToken } from "./pushTokens";
import { devicesFor } from "./pushAddress";
import { isPushUid, isRecipient, previewOwnerPush, readOwnerPush, readPushHistory, sendOwnerPush } from "./ownerPush";
import { cancelWait, ownWaits, previewSearchNotice, readSearchNotice, seenWait, sendSearchNotice, startWait, waitingBySearch, waitKeyOf } from "./searchWaits";
import { activeFeedTop, FEED_TOP, FEED_TOP_MAX, forgetFeedTop, readFeedTop, readFeedTopBody, storedFeedTop } from "./feedTop";
import { queueCounts, queueTotal } from "./queueCounts";
import { askCommonsFully, attributionsByPicture, attributionsOf, catalogueCopyTools, commonsFilesOf, commonsKnownBefore, copiesWanted, copyCataloguePictures, coverCopiesWanted, firstWithoutPage, keepCopiesForLater, withCatalogueCopies, type CardPicture } from "./cataloguePictures";
import { copySwitches } from "./pictureCopies";
import { removeUploadedPhoto, restoreUploadedPhoto, slotAfterFace, takeDownFace, UNDO_WINDOW_MS } from "./facePhoto";
import { onRequest } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { FieldPath, FieldValue, getFirestore, Timestamp } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { getAuth } from "firebase-admin/auth";
import type { Request, Response } from "express";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { awaitsApproval, feedApprovalOn, inFeeds, noteCommunityReview, waitsOnPublish } from "./feedApproval";
import { doPublishAfter, queuePublishAfter, type PublishAfterJob } from "./publishAfter";
import { linkLanguagesOf, queuePictureWarm, warmPathsOf } from "./pictureWarm";
import { requireAppCheck } from "./appCheck";
import { realTakedownPictureTools, takeDownPictures } from "./webCdnPurge";
import { publicMediaResponses, storageMediaUrl } from "./publicMedia";
import { E2E_ERASE_DURING_WRITE_MARKS, E2E_ERASED_DURING_WRITE, E2E_HIDE_DURING_WRITE_MARKS, isDemoEmulator, secretsOutsideDemo } from "./emulator";
import { ACCOUNT_ERASED_BODY, erasedWithin, markErased, publicNameOf, requireUser, type Identity } from "./auth";
import { rulesRefusal } from "./rulesConsent";
import { GUEST_READER_UID, guestReadable, guestReader, sendsNoToken } from "./guestReads";
import { adultHintOf, hintTextsOf, isHouse, marksAfter, popularKeyOf, readMarkBody, scoreOf, SCORE_DAYS, scoreOfKey } from "./feedMarks";
import {
  backfillEstimates,
  countOpen,
  countRanking,
  countTook,
  daysOf,
  LIST_STATS,
  openerOf,
  openFrom,
  placeMarks,
  POPULAR_BACKFILL,
  POPULAR_RUN,
  serviceRead,
  sumDays,
  sweepOpeners,
  tookShare,
  windowOf,
  type DayFigures,
  type Sums,
} from "./listStats";
import { checkPictures, readCheckBody } from "./pictureCheck";
import { type Ban, type BanLength, banFrom, isBanLength, isBanned, noticeFor } from "./bans";
import { claimListSlot } from "./publishLimit";
import { claimPublicListQuota, decidePublicListQuota, readPublicListQuotaLimit, type PublicListQuota } from "./publicListQuota";
import { boardLineage } from "./boardOrigin";
import { queuePictureCopies } from "./pictureCopyUpkeep";
import { countsAsTake } from "./takes";
import { liftBanLogged, readBan, replaceKeptBans } from "./banIdentities";
import { banTarget, decideHide, groupReports, mayJudge, REPORT_REASONS, weighsOnHiding, type QueuedReport } from "./moderation";
import {
  decideWordingConcern,
  ENOUGH_TO_JUDGE,
  realModeration,
  wordsOf,
  type WordingConcern,
  type WordingVerdict,
} from "./wording";
import { isPictureId, type SafeSearchVerdict } from "./safety";
import {
  anonymityAfter,
  refusesAnonymity,
  fillVisible,
  isAnonymous,
  mineFor,
  nameMissingField,
  ownAuthor,
  shownAuthor,
  viewerFollowsFor,
  authorsToAsk,
  type ListReader,
} from "./anonymous";
import { auditEntry, changedFields, type AuditAction, type AuditEntry } from "./audit";
import {
  bylineOf,
  decideEditorialAccess,
  decideTranslations,
  EDITORIAL_UID,
  editorialByline,
  PERSONAL_TRANSLATION_LOCALES,
  pruneTranslations,
  readListLanguage,
  searchAfterTranslations,
  titleNames,
  translatableStrings,
  type Byline,
  type StaffRole,
  type Translations,
} from "./editorial";
import { decideTiers, readTiersRequest } from "./editorialTiers";
import { FRESH_DAYS, FRESH_PAGES, FRESH_READ, freshEligible, freshRow } from "./freshRow";
import { matchPeople, MIN_QUERY_LENGTH, personOf, type Person } from "./people";
import {
  chunked,
  cursorOf,
  decideFollow,
  followId,
  followedAuthors,
  isUid,
  MAX_FOLLOWING,
  mergePages,
  readCursor,
  sortOrder,
  type Cursor,
  type Sort,
} from "./follows";
import {
  addressOf,
  copyAsFace,
  committedOwnCopies,
  copyForPublication,
  refusedAmong,
  discardPublished,
  retireUnusedPublished,
  adoptForeignCopies,
  discardCopiesIn,
  edgesMarkedIn,
  sourcesInNames,
  publishedNamesIn,
  ownCopiesCurrent,
} from "./publishedPictures";
import {
  checkedFace,
  committedOutsideCopies,
  copyOutside,
  MAX_OUTSIDE_PICTURES_PER_LIST,
  outsideAddressesIn,
  outsideName,
  realOutsideTools,
  removeUnlessWritten,
  withCopies,
} from "./outsidePictures";
import {
  FEED_PAGE_SIZE,
  REPORT_PAGE_SIZE,
  MAX_TITLE_LENGTH,
  MAX_LISTS_PER_AUTHOR,
  automaticPreviews,
  decidePublish,
  keptPictureFocus,
  picturesWanted,
  readBoardUid,
  snapshotFits,
  settle,
  tierCountsOf,
  type PublishDecision,
  type PublishDraft,
} from "./publishing";
import {
  arrangementFromRows,
  creditNeedsRewrite,
  decidePublication,
  isOwnedRanking,
  addedCardsBody,
  rankInstead,
  rankingPrecheck,
  rankingRefusal,
  rankingWrite,
  rankingRowsOver,
  publicationBaseline,
  RANKINGS_PAGE_SIZE,
  readRankingBody,
  rowsFromDocument,
  rowsToDocument,
  readTakenFrom,
  currentAddresses,
  shownCredit,
  type BasedOn,
  type Card,
  type Publication,
  type SourceList,
} from "./rankings";
import {
  authorRanking,
  likeCursor,
  likeId,
  likeQuota,
  likeRefusal,
  LIKE_QUOTA,
  MAX_RANKINGS_ORDERED,
  RANKING_LIKES,
  rankingFolderOf,
  rankingIdOf,
  rankingsPage,
  readLikeCount,
  readLikeCursor,
  readLikeEvents,
  type LikeRefusal,
  type RankingKey,
} from "./rankingLikes";
import { discardRankingRemains } from "./rankingRemains";
import { newSharedFolder, ownerOfLink, removeSharedCards, removeSharedCardsWhere, SHARED_CARDS, SHARED_CARDS_PATH, sharedCardsId, sharedCardsRefusal, sharedCardsWire, sharedFolderOf, sharedKeys, type SharedRefusal } from "./sharedCards";
import {
  ACTIVITY_WINDOW_MS,
  answerFor,
  APPROVED_EDIT_FIELDS,
  base36Of,
  BUILT_IN_SECTION_IDS,
  BUILT_IN_SECTIONS,
  builtInRecord,
  collageImage,
  checkName,
  countWithout,
  decideDeletion,
  decideOrder,
  decideProposal,
  decideProposalQuota,
  decideSectionAction,
  decideSectionChoice,
  decideWithdrawal,
  DEFAULT_ICON,
  findClash,
  followedSectionRun,
  isOpen,
  isSectionId,
  liveTopics,
  MAX_DECLINE_NOTE_LENGTH,
  mayCall,
  notYetEditable,
  PENDING_EDIT_FIELDS,
  pictureEditRefusal,
  namesAfter,
  nameKey,
  NEUTRAL_COLOURS,
  NEW_WINDOW_MS,
  newSection,
  noStats,
  orderSections,
  OTHER,
  pickCollage,
  pickSectionId,
  proposalAllowance,
  readSectionEdits,
  recentProposals,
  releasedNames,
  reservationClash,
  SECTION_ACTIONS,
  SECTION_STATS_TTL_MS,
  sectionFollowId,
  SECTIONS_TTL_MS,
  sectionsListedFor,
  sectionView,
  TimedCache,
  waitingFor,
  WITHDRAWN_LISTS,
  type CollageCandidate,
  type EditRefusal,
  type NameClash,
  type NameReservation,
  type ProposalRefusal,
  type Role,
  type SectionAction,
  type SectionActionRefusal,
  type SectionCall,
  type SectionChoice,
  type SectionEdits,
  type SectionOutcome,
  type SectionPicture,
  type SectionRecord,
  type SectionStats,
  type SectionStatus,
  type SectionView,
  finishCallOf,
  TOPIC_DECISIONS,
  type TopicDecision,
  type Viewer,
  withdrawalAnswer,
} from "./sections";
import {
  coloursFromChosenTint,
  coloursFromPalette,
  coloursFromPicture,
  coloursFromTint,
  paletteOf,
  type ColourPair,
  type SectionColours,
} from "./sectionColours";
import { CONTENT_TYPES, judgePicture, type PictureRefusal } from "./imageSize";
import {
  bucketName,
  discardProposalPicture,
  discardSectionPictures,
  discardStoredPicture,
  keepForProposal,
  pictureIdOf,
  proposalPath,
  publishSectionPicture,
  readOwnPicture,
  readStoredPicture,
  realPictureColours,
  sectionPicturePath,
  discardTopicPictures,
  keepingOnlyIfWritten,
  replacedSectionPicture,
  replacedTopicPicture,
  tokenAddressOf,
  topicPicturePath,
} from "./sectionPictures";
import { decideApproveAsTopic, decideMergeIntoTopic, mergeTopicId, nameClashOf, topicKeyOf } from "./proposalTopic";
import { adminKeeps, publishedByFor, readAdminListsQuery, readsBySection } from "./adminLists";
import { holdStaffMoves, readMovedByStaff, recordStaffMove, stillMoved, type MovedByStaff } from "./staffMoves";
import { searchListsPage } from "./listSearch";
import { matchesSearch, missOf, searchFieldsFor, searchQueryOf } from "./search";
import { addDays, countableSearch, dayOf, daysFrom } from "./statsKeys";
import { igdbClientId, igdbClientSecret, pictureTmdbToken, routePictures, serperApiKey } from "./pictureSearch";
import { routeLinkPicture, routeLinkQuota } from "./pictureLinks";
import { manualCredits } from "./manualAttribution";
import { contentRevisionOf, contentWritten, keptContentRevision, nextRevision, readBaseRevision, readUpdateKey, revisionOf, updatedBefore, updateKeysAfter } from "./listRevision";
import { sameByMeaning } from "./sameList";
import { fileWordingConcernOn, hideAfterReports, type LateMark } from "./lateModeration";
import { fileSubjectReport, readSubjectQueue, readTarget, settleSubjectReports } from "./subjectReports";
import {
  approvalWrite,
  asAuthorSees,
  authorMarks,
  holdsUpdate,
  mayHoldUpdate,
  nextRevisionAfter,
  PENDING_UPDATES,
  pendingFieldsOf,
  placeGoneSince,
  readPendingUpdate,
  readRefusedMark,
  refusalReason,
  staleForAuthor,
  whyOf,
  wordingWithin,
  type PendingUpdate,
  type TextsWhy,
} from "./updateReview";
import {
  checkTexts,
  chosen,
  listNotesNow,
  listNotesRefs,
  markTextsJudged,
  MAX_HIDDEN,
  nextListNotes,
  NO_LIST_NOTES,
  notesInAnswer,
  notesOnList,
  placesOf,
  readChoice,
  readListNotes,
  readSentNotes,
  removeListNotes,
  sameListNotes,
  settleListNotes,
  textsForStaff,
  textsToAsk,
  writeListNotes,
  type ListNotes,
  type NotesOnList,
  type ShownText,
} from "./listNotes";
import { catalogueSourceOf, catalogueTitleCredit, commonsFileOf, copySourceOf, manualOf, type CatalogueCredit, type CommonsDetails, type ManualAttribution } from "./pictureAttribution";
import { FOCUS_RANGE, readFocus, type CoverFocus } from "./coverFocus";
import { LIST_SOURCE_RULE, readListSource, type ListSource } from "./listSource";
import { chargeVision, VisionLimit } from "./visionBudget";
import { phaseClock } from "./phaseClock";
import { countToday, nextDayMs } from "./dailyCount";
import { routeUploadQuota } from "./uploadQuota";
import { platformOf, routeAdminStats, routeClientStats, watchRequest } from "./stats";
import { markedRun, readJobs } from "./jobRuns";
import { finishOwnUnpublishing, finishUnpublishing, realUnpublishingTools, unpublishingOf, unpublishingRecord } from "./unpublishing";
import {
  cleanTopicName,
  refusedTopicLocale,
  decideAttachment,
  decideTopicAction,
  decideTopicCreation,
  decideTopicDeletion,
  decideTopicEdit,
  followsAfterMerge,
  impliedTopic,
  MAX_TOPIC_HOPS,
  topicHop,
  readTopicNames,
  readTopicPictureId,
  isTopicId,
  mayKnowProposer,
  orderMine,
  readTopicRequest,
  similarTopics,
  SIMILAR_TOPICS,
  topicReservationClash,
  topicsCursor,
  topicsPageSize,
  TOPIC_ACTIONS,
  type Attachment,
  type KnownTopic,
  type Topic,
  type TopicAction,
  type TopicReader,
  type TopicRequest,
  type TopicReservation,
  type TopicStatus,
} from "./topics";

const PUBLISHED = "publishedLists";
const REPORTS = "reports";
const FOLLOWS = "follows";
const TAKES = "takes";
const BANS = "bans";
/** One document per author: current-list lock or rolling events, claimed in the list-creation transaction. */
const PUBLISH_LOCKS = "publishLocks";
const TOPICS = "topics";
const TOPIC_FOLLOWS = "topicFollows";
const ROLES = "roles";
const RANKINGS = "rankings";
const SECTION_FOLLOWS = "sectionFollows";
const SECTIONS = "sections";
const CONFIG = "config";
/** One document per name a section holds, so two claims to one name meet in one place. */
const SECTION_NAMES = "sectionNames";
/** One document per account that proposes, holding the times of its recent proposals. */
const SECTION_PROPOSERS = "sectionProposers";
const SECTIONS_CONFIG = "sections";
/** One line per decision the owner or a moderator made. */
const AUDIT_LOG = "auditLog";
/** `POST /lists/report` and `POST /lists/report/settle` (src/subjectReports.ts). */
const REPORT_PATH = "report";
/** One document per lower-cased topic name, so two claims to one name meet in one place. */
const TOPIC_NAMES = "topicNames";
const VERBS = ["report", "takedown", "dismiss", "taken", "move", "approve"];

/** Paths that are not about one list: topics and the people who may decide them. */
const TOPICS_PATH = "topics";
const MODERATORS_PATH = "moderators";
/** The author's own texts on a list's cards (src/listNotes.ts, 02.01.2027). */
const NOTES_PATH = "notes";
const RANKINGS_PATH = "rankings";
const SECTIONS_PATH = "sections";
const PROPOSALS_PATH = "proposals";
const QUEUE_PATH = "queue";
const ORDER_PATH = "order";
const NAME_CHECK_PATH = "name-check";
const ADMIN_PATH = "admin";
/** A device's push token: `/lists/push/token` (src/pushTokens.ts, 11.12.2026). */
const PUSH_PATH = "push";
/** `/lists/admin/push`: the owner's pushes (src/ownerPush.ts); `/lists/admin/feed-top`: lists on top of the feed (src/feedTop.ts). */
const ADMIN_PUSH_PATH = "push";
const FEED_TOP_PATH = "feed-top";
/** `/lists/search/notify`: "Notify me when it's made"; `/lists/admin/search-waits`: the owner tells them (src/searchWaits.ts). */
const SEARCH_WAIT_PATH = "search";
const ADMIN_SEARCH_WAITS_PATH = "search-waits";
const EDITORIAL_PATH = "editorial";
const TRANSLATIONS_PATH = "translations";
const COVER_PATH = "cover";
const TIERS_PATH = "tiers";
const SEARCH_MISSES_PATH = "search-misses";
/** `POST /lists/stats` (a client's usage batch) and `GET /lists/admin/stats` (the owner's screen). */
const STATS_PATH = "stats";
/** `/lists/admin/jobs`: what each scheduled job did last (src/jobRuns.ts). */
const JOBS_PATH = "jobs";
const PICTURES_PATH = "pictures";
const SEARCH_MISSES = "searchMisses";
const CANDIDATES_PATH = "candidates";
const BANS_PATH = "bans";
const APPROVE_AS_TOPIC: TopicDecision = "approve-as-topic";
const MERGE_INTO_TOPIC: TopicDecision = "merge-into-topic";

/** How many accounts the candidate index holds at most; past that, appointing needs the uid. */
const MAX_INDEXED_ACCOUNTS = 10_000;

/** How long the candidate index is kept before Auth is listed again. */
const PEOPLE_TTL_MS = 5 * 60 * 1000;

/** How many proposals the moderators' queue reads at once. */
const SECTION_QUEUE_READ = 200;

/** How many times a new section's id is picked again after losing a race for it. */
const SECTION_ID_ATTEMPTS = 5;

/** How many of a section's most taken lists are read to find four pictures for its collage. */
const COLLAGE_READ = 24;

/** Firestore takes five hundred writes in a batch; a topic's lists are rewritten in parts under that. */
const WRITES_PER_BATCH = 400;

/** How many of somebody's own topics, or of the queue, one answer carries. */
const TOPICS_READ = 100;

/** Not a list at all: turning one of your own pictures into a face. */
const FACE = "face";

/** Nor is this one: following an author, or stopping. */
const FOLLOW = "follow";

/**
 * How many authors the empty following screen offers, and how many lists are
 * read to find them. Read wider than offered because the lists people have
 * taken most are not by that many different people.
 */
const SUGGESTIONS = 12;
const SUGGESTIONS_READ = 60;

// The owner is named by configuration: `moderatorUid` and `moderatorEmail` (src/staffParams.ts).

/**
 * Two keys to one door: a uid dies with a lost account, while the address
 * survives and can be signed in with again. The address is only ever the one
 * the provider verified, so this cannot be claimed by asserting it.
 */
export function isModerator(
  identity: Pick<Identity, "uid" | "email">,
  configuredUid: string = moderatorUid.value(),
  configuredEmail: string = moderatorEmail.value(),
): boolean {
  // An unset moderator makes nobody one. The other way round would hand the
  // takedown button to everybody the first time the parameter went missing.
  const byUid = configuredUid.length > 0 && configuredUid === identity.uid;
  const byEmail =
    configuredEmail.length > 0 &&
    identity.email !== null &&
    configuredEmail.trim().toLowerCase() === identity.email;
  return byUid || byEmail;
}

/**
 * The configured person is the owner; whoever they have appointed since is a
 * moderator, by a role in the database written only by these functions on
 * the owner's word. The owner alone appoints, so the door is still one
 * person's to open.
 */
async function roleOf(identity: Identity): Promise<Role | null> {
  if (isModerator(identity)) return "owner";
  const role = await getFirestore().collection(ROLES).doc(identity.uid).get();
  return role.exists && role.get("moderator") === true ? "moderator" : null;
}

async function isModeratorNow(identity: Identity): Promise<boolean> {
  return (await roleOf(identity)) !== null;
}

/** The role of somebody who is not the caller, by the same two keys and the same document. */
export function authorRoleOf(
  author: Pick<Identity, "uid" | "email">,
  appointed: boolean,
  configuredUid: string = moderatorUid.value(),
  configuredEmail: string = moderatorEmail.value(),
): Role | null {
  if (isModerator(author, configuredUid, configuredEmail)) return "owner";
  return appointed ? "moderator" : null;
}

async function roleOfAuthor(uid: string): Promise<Role | null> {
  if (uid === EDITORIAL_UID) return null;
  const appointed = (await getFirestore().collection(ROLES).doc(uid).get()).get("moderator") === true;
  if (appointed || isModerator({ uid, email: null })) return authorRoleOf({ uid, email: null }, appointed);
  return authorRoleOf({ uid, email: await verifiedEmailOf(uid) }, false);
}

async function verifiedEmailOf(uid: string): Promise<string | null> {
  try {
    const account = await getAuth().getUser(uid);
    return account.emailVerified && account.email ? account.email.trim().toLowerCase() : null;
  } catch (error) {
    if ((error as { code?: unknown }).code === "auth/user-not-found") return null;
    throw error;
  }
}

/** Answers the refusal when a moderator would judge a staff member's list; the owner is never refused. */
async function refusedAsStaffTarget(response: Response, role: Role, authorUid: string | null): Promise<boolean> {
  if (role === "owner" || authorUid === null || authorUid === "") return false;
  if (mayJudge(role, await roleOfAuthor(authorUid))) return false;
  response.status(403).json({ error: "A staff member's list is the owner's to judge", code: "TARGET_IS_MODERATOR" });
  return true;
}

const MAX_NOTE_LENGTH = 500;


interface StoredList {
  /** Words to be found by (src/search.ts); absent on a list stored before search had them. */
  searchKeys?: string[];
  authorUid: string;
  authorName: string;
  /** Since 03.12.2026 (PX21): the author gave no name and authorName is the stand-in. */
  authorNameMissing?: boolean;
  authorPhotoUrl: string | null;
  title: string;
  titleLower: string;
  category: string;
  tiers: unknown[];
  items: unknown[];
  itemCount: number;
  coverImageUrl: string | null;
  /** The house editor's credit for [coverImageUrl] (`manualAttribution.ts`); a house list's only. */
  coverAttribution?: ManualAttribution | CatalogueCredit;
  /** Which part of [coverImageUrl] shows (`coverFocus.ts`); absent or null for the centre. */
  coverFocus?: CoverFocus | null;
  /**
   * [coverImageUrl] is a cover staff gave a person's list (`PUT /lists/editorial/{id}/cover`, 17.12.2026), with
   * its credit in [coverAttribution]. It stays through its author's Updates until they set a cover of their own.
   */
  coverByStaff?: boolean;
  /** Where a house list comes from (`listSource.ts`); a house list's only. */
  listSource?: ListSource;
  previewImages: string[];
  tierColors: string[];
  /** The topic this list carries, if any; the name is copied so a card needs no second read. */
  topicId?: string | null;
  topicName?: string | null;
  /** The author's own proposed section, which the list moves into once approved; meanwhile it sits in `category`. */
  proposedSection?: string | null;
  updatedAt?: FirebaseFirestore.Timestamp;
  /** When the list was first published; republishing never moves it. */
  publishedAt?: FirebaseFirestore.Timestamp;
  /** Moves with every write to what the list shows, by anyone (src/listRevision.ts). */
  revision?: number;
  /**
   * Out of the feed while somebody looks at it. Set by enough complaints,
   * cleared by the person who reads them. Absent on every list published
   * before any of this existed, which reads as false and is correct.
   */
  underReview?: boolean;
  /** Waiting for approval before any feed (src/feedApproval.ts); removed once approved. */
  awaitingApproval?: boolean;
  /** An Update of it waits for staff in `pendingUpdates/{id}` (src/updateReview.ts); only its author is told. */
  pendingUpdate?: { revision: number; at?: FirebaseFirestore.Timestamp };
  /** Why staff refused its last Update, until its author publishes again (src/updateReview.ts). */
  updateRefused?: { reason: string; at: number; revision: number };
  picturesFrom?: string[];
  /**
   * Somebody looked at this snapshot and left it up, so complaints about it no
   * longer take it out of the feed. Per snapshot: republishing makes a new one.
   */
  reviewed?: boolean;
  /**
   * Written as zero at publication rather than left absent: Firestore leaves
   * documents without the field out of an ordering on it entirely.
   */
  takeCount?: number;
  /** How many readers have placed this list's cards their own way. Zero at publication, like takeCount. */
  rankingCount?: number;
  /** The list this one was made from, when a reader changed the cards rather than only placing them. */
  basedOn?: BasedOn | null;
  /** Published without the author's name; the author is still stored, for owning it. */
  anonymous?: boolean;
  /** Which cards show a text of the author's own; the texts are kept apart (src/listNotes.ts). Absent until a choice is made. */
  cardNotes?: NotesOnList;
  /** Cards per tier in tier order, the unranked last; worked out on read for lists published before it was kept. */
  tierCounts?: number[];
  /** A house list's texts in the readers' languages (src/editorial.ts). */
  translations?: Translations;
  /** The language its author wrote it in, when staff marked it (`readListLanguage`); a publication never writes it. */
  language?: string;
  /** The device's uid of the board it was published from; absent when the device did not say. */
  boardUid?: string;
  /** Where staff moved the list from and to (src/staffMoves.ts); absent when it sits where its author put it. */
  movedByStaff?: MovedByStaff;
  /** Staff's marks (src/feedMarks.ts, 17.12.2026); never written by a publication. */
  offNew?: boolean;
  offHome?: boolean;
  staffPick?: boolean;
  houseShelf?: number;
  /** The daily Popular score, its place and the order Popular reads (src/feedMarks.ts). */
  popularScore?: number;
  popularPlace?: number | null;
  popularKey?: string;
}

interface StoredRanking {
  listId: string;
  uid: string;
  authorName: string;
  authorNameMissing?: boolean;
  authorPhotoUrl: string | null;
  arrangement: (number | null)[];
  /** The cards of each tier left to right; absent on rankings stored without them. */
  rows?: { items: number[] }[];
  sourceVersion?: number;
  tierLabels: string[];
  updatedAt?: FirebaseFirestore.Timestamp;
  /** How many people like it; kept for the order, never sent. Absent on rankings nobody has liked yet. */
  likeCount?: number;
  /** The reader's own cards, after the list's: `{title, imageUrl, credit?, attribution?}`. */
  addedCards?: Record<string, unknown>[];
  /** The rows with the added cards placed too, at `N+k`; kept only beside `addedCards`. */
  allRows?: { items: number[] }[];
  /** The lists whose published pictures the added cards hold copies of, as a list's `picturesFrom`. */
  picturesFrom?: string[];
}

function refuse(response: Response, decision: Exclude<PublishDecision, { ok: true }>): void {
  switch (decision.reason) {
    case "not_signed_in":
      response.status(403).json({ error: "Sign in to publish", code: "NOT_SIGNED_IN" });
      return;
    case "too_many_lists":
      response.status(409).json({ error: "Too many published lists", code: "TOO_MANY_LISTS" });
      return;
    case "too_many_tiers":
      response.status(400).json({ error: decision.detail, code: "TOO_MANY_TIERS" });
      return;
    // Its own status so the app can name the limit instead of saying
    // "something went wrong" to someone with three hundred cards.
    case "too_large":
      response.status(413).json({ error: decision.detail, code: "TOO_LARGE" });
      return;
    case "invalid":
      response.status(400).json({ error: decision.detail, code: "INVALID" });
      return;
  }
}

/** Replace the bounded map of visible file tags as a whole while retaining the normal nested merge on other fields. */
function mergePublished(transaction: FirebaseFirestore.Transaction, ref: FirebaseFirestore.DocumentReference, write: Record<string, unknown>): void {
  const { collageBytes, ...fields } = write;
  transaction.set(ref, fields, { merge: true });
  if (collageBytes !== undefined) transaction.update(ref, { collageBytes });
}

/** A list as one reader is told it, with that reader's ownership and follow state. */
export function toSummary(
  id: string,
  data: StoredList,
  reader: ListReader | null = null,
  followed: ReadonlySet<string> | null = null,
) {
  const { collageUrl, ...art } = collageArtOf(id, data);
  return {
    id,
    title: data.title,
    names: titleNames(data.title, data.translations),
    ...shownAuthor(data),
    ...mineFor(data, reader),
    ...viewerFollowsFor(data, reader, followed),
    tierCounts: Array.isArray(data.tierCounts)
      ? data.tierCounts
      : tierCountsOf((data.tiers ?? []).length, (data.items ?? []) as { tierIndex?: unknown }[]),
    category: data.category ?? "other",
    itemCount: data.itemCount,
    ...art,
    ...(data.coverFocus && art.coverImageUrl !== null ? { coverFocus: data.coverFocus } : {}),
    ...(data.listSource ? { listSource: data.listSource } : {}),
    ...(collageUrl === undefined ? {} : { collageUrl }),
    tierColors: data.tierColors ?? [],
    topicId: data.topicId ?? null,
    topicName: data.topicName ?? null,
    updatedAt: data.updatedAt?.toMillis() ?? 0,
    takeCount: data.takeCount ?? 0,
    rankingCount: data.rankingCount ?? 0,
    basedOn: shownCredit(data.basedOn),
    // Since 17.12.2026: the chip everybody sees; a person's list on the home page only.
    ...(staffPickShown(data) ? { staffPick: true } : {}),
  };
}

/**
 * A new list's place in Popular until the next daily score: none yet, among its equals by its looks and its
 * publication (now), so `orderBy("popularKey")` never leaves it out.
 */
function newPopularFields(data: StoredList): { popularScore: number; popularPlace: null; popularKey: string } {
  return { popularScore: 0, popularPlace: null, popularKey: popularKeyOf(0, data, Date.now()) };
}

/** Whether a list carries the Staff pick chip: a person's list, not kept off the home page. */
function staffPickShown(data: StoredList): boolean {
  return data.staffPick === true && !isHouse(data) && data.offHome !== true;
}

/**
 * The list's place in the home page's Popular as the admin shows it: none while it is kept off the home page.
 * The stored `popularPlace` of such a list is the place it would take there (`scorePopular`), so taking the
 * mark off shows its place again at once, not after the night's run (QA B1, 18.12.2026).
 */
function shownPlace(data: StoredList | null): number | null {
  return data !== null && data.offHome !== true && typeof data.popularPlace === "number" ? data.popularPlace : null;
}

/** Staff's marks and the daily score as the admin shows them (never in an answer to anybody else). */
function staffMarksOf(data: StoredList) {
  return {
    offNew: data.offNew === true,
    offHome: data.offHome === true,
    staffPick: staffPickShown(data),
    houseShelf: isHouse(data) && typeof data.houseShelf === "number" ? data.houseShelf : null,
    house: isHouse(data),
    popularScore: typeof data.popularScore === "number" ? data.popularScore : null,
    popularPlace: shownPlace(data),
  };
}

interface StoredTopic {
  name: string;
  nameLower: string;
  section: string | null;
  status: TopicStatus;
  /** The section the proposer wanted; the moderator's hint, not the answer. */
  requestedSection: string | null;
  createdBy: string;
  proposerName: string;
  /** Named by a list published anonymously, so its proposer is that list's author. */
  proposedAnonymously?: boolean;
  createdAt?: FirebaseFirestore.Timestamp;
  decidedAt?: FirebaseFirestore.Timestamp | null;
  decidedBy?: string | null;
  listCount?: number;
  followerCount?: number;
  mergedInto?: string | null;
  names?: Record<string, string>;
  /** Public, at topics/{id}/{pictureId}; absent or null for a topic without one. */
  picture?: SectionPicture | null;
  /** The staff's credit for the picture, kept while the picture stays; null or absent for none. */
  pictureAttribution?: ManualAttribution | CatalogueCredit | null;
  /** Which part of the picture shows (`coverFocus.ts`), kept while the picture stays; null or absent for the centre. */
  pictureFocus?: CoverFocus | null;
}

function knownTopic(id: string, data: StoredTopic): KnownTopic {
  return {
    id,
    name: data.name,
    nameLower: data.nameLower,
    status: data.status,
    section: data.section ?? null,
    createdBy: data.createdBy,
  };
}

/** A topic as one reader is told it; see `mayKnowProposer` for who learns who proposed it. */
export function toTopic(id: string, data: StoredTopic, following: boolean, reader: TopicReader): Topic {
  return {
    id,
    name: data.name,
    names: data.names ?? {},
    section: data.section ?? null,
    status: data.status,
    listCount: data.listCount ?? 0,
    followerCount: data.followerCount ?? 0,
    following,
    ...(mayKnowProposer(data, reader) ? { createdBy: data.createdBy } : {}),
    mergedInto: data.mergedInto ?? null,
    pictureUrl: data.picture?.url ?? null,
    ...(data.picture?.url && data.pictureAttribution ? { pictureAttribution: data.pictureAttribution } : {}),
    ...(data.picture?.url && data.pictureFocus ? { pictureFocus: data.pictureFocus } : {}),
  };
}

/**
 * The staff's credit for a topic's picture, as a house list's `coverAttribution`:
 * decided (its page read for an author or licence left empty), "cleared" for
 * `null` or `manual: false`, undefined when the body says nothing. `manual: true`
 * may be left out. A credit sent back as [known] is kept without being read again.
 * A picture from a catalogue (a franchise's poster, cover or game art) has no
 * licence to name: a credit with none whose page is that title's on TMDB,
 * AniList, IGDB, Steam or Open Library is kept as the catalogue's, as a card's
 * is (`{source, link, id?}`, not manual; any author sent goes). Since 14.11.2026.
 */
/**
 * A staff credit that names no licence and links a catalogue's title page
 * (TMDB, AniList, IGDB, Steam, Open Library): the picture credited to that
 * catalogue, for a topic's picture and a house list's cover alike. Null for
 * any other credit.
 */
export function catalogueCreditOf(raw: unknown): CatalogueCredit | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const sent = raw as Record<string, unknown>;
  const licence = typeof sent.license === "string" ? sent.license.trim() : sent.license ?? "";
  return sent.manual !== false && licence === "" && (sent.licenseUrl ?? "") === "" ? catalogueTitleCredit(sent.link) : null;
}

async function topicCredit(raw: unknown, known: ManualAttribution | CatalogueCredit | null | undefined): Promise<ManualAttribution | CatalogueCredit | "cleared" | undefined | { error: string }> {
  if (raw === undefined) return undefined;
  if (raw === null) return "cleared";
  const catalogue = catalogueCreditOf(raw);
  if (catalogue !== null) return catalogue;
  const asked = typeof raw === "object" && !Array.isArray(raw) && (raw as Record<string, unknown>).manual === undefined ? { ...(raw as object), manual: true } : raw;
  const [credit] = await manualCredits([asked], [known !== null && known !== undefined && "manual" in known ? known : null]);
  if (credit === null || credit === undefined) return { error: "NO_LINK" };
  return credit as ManualAttribution | "cleared" | { error: string };
}

function badTopicCredit(response: Response, reason: string): void {
  response.status(400).json({ error: "That credit cannot be kept: it needs a known licence and the page it stands on", code: "BAD_ATTRIBUTION", reason, detail: "pictureAttribution" });
}

/**
 * The path's segments after /lists. Hosting hands the function its own name
 * as the first segment, a direct call does not; only that first one goes,
 * since a later "lists" is a route of its own (/lists/admin/lists).
 */
/** The longest path segment taken: a uid is at most 128 characters, a list id 20. */
export const MAX_SEGMENT = 200;
/** The longest search sent: clients send at most 100 characters; what is longer is no name. */
export const MAX_QUERY_SENT = 500;

export function tooLongQuery(raw: unknown): boolean {
  const values = Array.isArray(raw) ? raw : [raw];
  return values.some((value) => typeof value === "string" && [...value].length > MAX_QUERY_SENT);
}

export function segmentsOf(path: string): string[] {
  const segments = path.replace(/^\/+|\/+$/g, "").split("/").filter((part) => part.length > 0);
  return segments[0] === "lists" ? segments.slice(1) : segments;
}

export const lists = onRequest(
  {
    region: "europe-west1",
    timeoutSeconds: 30,
    // Room for a board, its own photographs and the pictures from other sites in flight.
    memory: "512MiB",
    maxInstances: 10,
    // Picture search asks TMDB, IGDB and the paid web search itself (src/pictureSearch.ts).
    secrets: secretsOutsideDemo([pictureTmdbToken, igdbClientId, igdbClientSecret, serperApiKey]),
    // One copy kept warm: a cold start cost 2-5 s on every first open of
    // Community, a face or a publish. About three dollars a month at this size.
    minInstances: 1,
  },
  async (request, response) => {
    // Every answer, an error too, is about one account or costs a call: no cache may keep it (22.11.2026).
    response.setHeader("Cache-Control", "no-store");
    // Usage statistics, counted once the answer is out and without who asked (`stats.ts`, 20.11.2026).
    watchRequest("lists", request, response, segmentsOf(request.path));
    if (!(await requireAppCheck(request, response))) {
      return;
    }
    // A public read with App Check and no token at all is a guest's (src/guestReads.ts, 28.11.2026).
    const identity = sendsNoToken(request.header("Authorization")) && guestReadable(request.method, segmentsOf(request.path), request.query as Record<string, unknown>)
      ? guestReader()
      : await requireUser(request, response);
    if (!identity) {
      return;
    }

    publicMediaResponses(response);

    // Everything after /lists: nothing, an id, an id plus a verb, or "reports"
    // and "mine". Firestore ids are twenty characters, so no word can be one.
    const segments = segmentsOf(request.path);
    const last = segments[segments.length - 1] ?? "";
    const verb = VERBS.includes(last) ? last : null;
    const id = (verb ? segments[segments.length - 2] : last) ?? "";
    const hasId = id.length > 0;
    const makingAFace = !verb && segments[0] === FACE;
    const aboutAnAuthor = !verb && segments[0] === FOLLOW;
    const authorUid = segments[1] ?? "";
    const listingReports = !verb && id === "reports";
    const listingMine = !verb && id === "mine";
    const listingFollowing = !verb && id === "following";
    const query = request.query as Record<string, unknown>;
    // No id, uid or word here is this long; Firestore would refuse it as a 503 (QA D10, 19.11.2026).
    if (segments.some((segment) => segment.length > MAX_SEGMENT)) {
      return void response.status(404).json({ error: "No such route", code: "NOT_FOUND" });
    }
    if (tooLongQuery(request.query.q)) {
      return void response.status(400).json({ error: `Search for at most ${MAX_QUERY_SENT} characters`, code: "QUERY_TOO_LONG" });
    }
    if (movesLists(request.method, segments, verb, makingAFace || aboutAnAuthor)) noteSectionCountsAfter(response);
    // The rules for public content, once they are required (src/rulesConsent.ts): an account that has not
    // accepted the ones in force posts nothing others see. Guests are refused by each route as before.
    const forRules = await rulesRefusal(identity, request.method, segments, () => isModeratorNow(identity));
    if (forRules !== null) {
      response.setHeader("Cache-Control", "no-store");
      return void response.status(403).json(forRules);
    }

    try {
      // Topics and moderators have their own small trees of paths.
      if (segments[0] === TOPICS_PATH) {
        return await routeTopics(request.method, segments.slice(1), query, request.body, response, identity);
      }
      if (segments[0] === MODERATORS_PATH) {
        return await routeModerators(request.method, segments.slice(1), query, request.body, response, identity);
      }
      if (segments[0] === BANS_PATH) {
        return await routeBans(request.method, segments.slice(1), response, identity);
      }
      if (segments[0] === REPORT_PATH && request.method === "POST" && (segments.length === 1 || (segments.length === 2 && segments[1] === "settle"))) {
        return segments.length === 1
          ? await reportAnything(response, identity, request.body)
          : await settleSubjectReports(response, identity, request.body, settlingTools(response, identity));
      }
      if (segments[0] === PUSH_PATH) {
        return await routePushToken(request.method, segments.slice(1), request.body, response, identity);
      }
      if (segments[0] === SEARCH_WAIT_PATH && segments[1] === "notify") {
        return await routeSearchWait(request.method, segments.slice(2), request.body, response, identity);
      }
      if (segments[0] === ADMIN_PATH) {
        return await routeAdmin(request.method, segments.slice(1), query, request.body, response, identity);
      }
      if (segments[0] === STATS_PATH && segments.length === 1 && request.method === "POST") {
        return await routeClientStats(request.body, response, identity.uid, platformOf(response));
      }
      if (segments[0] === PICTURES_PATH && segments[1] === "link" && segments.length === 2 && request.method === "POST") {
        return await routeLinkPicture(request.body, response, identity);
      }
      if (segments[0] === PICTURES_PATH && segments[1] === "link" && segments.length === 2 && request.method === "GET") {
        return await routeLinkQuota(response, identity);
      }
      if (segments[0] === PICTURES_PATH && segments[1] === "uploads" && segments.length === 2 && request.method === "GET") {
        return await routeUploadQuota(query, response, identity);
      }
      if (segments[0] === PICTURES_PATH) {
        return await routePictures(request.method, segments.slice(1), query, request.body, response, identity);
      }
      if (segments[0] === SEARCH_MISSES_PATH && segments.length === 1) {
        return await routeSearchMisses(request.method, request.body, response, identity);
      }
      if (segments[0] === EDITORIAL_PATH) {
        return await routeEditorial(request.method, segments.slice(1), query, request.body, response, identity);
      }
      if (segments[0] === SECTIONS_PATH) {
        return await routeSections(request.method, segments.slice(1), query, request.body, response, identity);
      }
      if (segments[1] === RANKINGS_PATH && segments[0]) {
        return await routeRankings(request.method, segments[0], segments.slice(2), query, request.body, response, identity);
      }
      if (segments[1] === SHARED_CARDS_PATH && segments[0]) {
        return await routeSharedCards(request.method, segments[0], segments.slice(2), request.body, response, identity);
      }
      if (segments[1] === NOTES_PATH && segments.length === 2 && segments[0]) {
        return await routeListNotes(request.method, segments[0], request.body, response, identity);
      }
      if (segments[0] === "classify" && segments.length === 1 && request.method === "POST") {
        return await classifyPublication(response, identity, request.body);
      }

      switch (request.method) {
        case "GET":
          if (listingReports) {
            return await readReports(response, identity);
          }
          if (listingMine) {
            return await readMine(response, identity);
          }
          if (listingFollowing) {
            return await readFollowing(response, identity);
          }
          if (aboutAnAuthor) {
            return authorUid
              ? await readFollowState(response, identity, authorUid)
              : await readSuggestedAuthors(response, identity);
          }
          if (!hasId && request.query.fresh === "1") {
            return await readFreshRow(response, identity);
          }
          return hasId
            ? await readOne(response, identity, id, readingOf(request))
            : await readFeed(response, identity, {
                category: categoryFilter(request.query.category),
                author: singleParam(request.query.author),
                topic: isTopicId(request.query.topic) ? request.query.topic : null,
                query: searchTerm(request.query.q),
                after: singleParam(request.query.after),
                sort: sortOrder(request.query.sort),
                following: request.query.following === "1",
              });
        case "POST":
          if (makingAFace) {
            return await makeFace(response, identity, segments[1] ?? "", query);
          }
          if (aboutAnAuthor) {
            return await follow(response, identity, authorUid);
          }
          if (verb) {
            if (!hasId) {
              return void response.status(400).json({ error: "Which list?" });
            }
            if (verb === "report") {
              return await report(response, identity, id, request.body);
            }
            if (verb === "taken") {
              return await recordTake(response, identity, id);
            }
            if (verb === "approve") {
              return await approveList(response, identity, id, request.body);
            }
            if (verb === "move") {
              return await moveList(response, identity, id, request.body);
            }
            // The ban travels with the takedown rather than as a call of its
            // own: one decision, one request, and no window in which a list
            // is gone but its author is not yet answered for.
            const asked = (request.body as { ban?: unknown } | null)?.ban;
            return await settleReports(
              response,
              identity,
              id,
              verb === "takedown",
              isBanLength(asked) ? asked : null,
            );
          }
          return await publish(response, identity, request.body, hasId ? id : null, undefined, linkLanguagesOf(request.header("X-TYL-Locale"), request.header("Accept-Language")));
        case "PATCH":
          return await refreshAuthor(response, identity);
        case "DELETE":
          if (aboutAnAuthor) {
            return await unfollow(response, identity, authorUid);
          }
          if (makingAFace && segments.length === 1) {
            return await removeFace(response, identity);
          }
          return hasId
            ? await unpublish(response, identity, id)
            : void response.status(400).json({ error: "Which list?" });
        default:
          return void response.status(405).json({ error: "Use GET, POST, PATCH or DELETE" });
      }
    } catch (error) {
      if (error instanceof VisionLimit) {
        response.setHeader("Retry-After", String(Math.max(1, Math.ceil((error.retryAtMs - Date.now()) / 1000))));
        return void response.status(429).json({ error: "Too many pictures checked today", code: "VISION_DAILY_LIMIT", retryAt: error.retryAtMs });
      }
      console.error("Community request failed", error);
      response.status(503).json({ error: "Unavailable", code: "UNAVAILABLE" });
    }
  },
);

/**
 * Their pictures live in a folder only they may read, so a face is a copy
 * somewhere everybody may, looked at by Vision on the same terms as a
 * published board. Catalogue art already has an address of its own.
 */
async function makeFace(response: Response, identity: Identity, pictureId: string, query: Record<string, unknown>): Promise<void> {
  if (pictureId === RESTORE_FACE) return restoreFace(response, identity);
  if (!isPictureId(pictureId)) {
    response.status(400).json({ error: "Which picture?", code: "INVALID" });
    return;
  }
  if (identity.isAnonymous) {
    response.status(403).json({ error: "Sign in first", code: "NOT_SIGNED_IN" });
    return;
  }

  const address = await copyAsFace(identity.uid, pictureId);
  if (address === null) {
    response.status(422).json({ error: "That picture cannot be a face", code: "PICTURE_REFUSED" });
    return;
  }
  // Only a photo uploaded from the device (`?upload=1`) is the account's photo, replacing the one before;
  // a card's picture worn as a face leaves the slot alone (`facePhoto.ts`).
  const photo = await slotAfterFace(identity.uid, pictureId, address, query);
  response.status(200).json({ url: address, photo });
}

/** A word no upload's id is: `POST /lists/face/restore` is Undo of "Remove your photo". */
const RESTORE_FACE = "restore";

/** "Remove your photo": the slot empties, every face showing it becomes the letter; its copy waits for Undo. */
async function removeFace(response: Response, identity: Identity): Promise<void> {
  if (identity.isAnonymous) {
    response.status(403).json({ error: "Sign in first", code: "NOT_SIGNED_IN" });
    return;
  }
  const removed = await removeUploadedPhoto(identity.uid);
  response.status(200).json({
    photo: null,
    removed: removed?.pictureId ?? null,
    wasWorn: removed?.wasWorn ?? false,
    undoUntil: removed === null ? null : removed.removedAt + UNDO_WINDOW_MS,
  });
}

/** Undo: the removed photo back in the slot while its copy is kept. */
async function restoreFace(response: Response, identity: Identity): Promise<void> {
  if (identity.isAnonymous) {
    response.status(403).json({ error: "Sign in first", code: "NOT_SIGNED_IN" });
    return;
  }
  const restored = await restoreUploadedPhoto(identity.uid);
  if (restored.ok) return void response.status(200).json({ photo: restored.photo, wasWorn: restored.wasWorn });
  if (restored.why === "taken") return void response.status(409).json({ error: "A new photo is already there", code: "CONFLICT", photo: restored.photo });
  response.status(404).json({ error: "Nothing to put back", code: "NOT_FOUND" });
}

/** Anything that could not be a section id means "no filter", not an error. */
function categoryFilter(raw: unknown): string | null {
  return isSectionId(raw) ? raw : null;
}

function singleParam(raw: unknown): string | null {
  return typeof raw === "string" && raw.trim().length > 0 ? raw.trim() : null;
}

/**
 * Firestore has no full-text search, so this is a prefix match on the
 * lower-cased title. Enough to find a list you half-remember the name of, and
 * honest about being no more than that.
 */
function searchTerm(raw: unknown): string | null {
  const trimmed = singleParam(raw);
  return trimmed ? trimmed.toLowerCase().slice(0, MAX_TITLE_LENGTH) : null;
}

interface FeedFilters {
  category: string | null;
  author: string | null;
  /** One topic's lists, in whatever section the topic has put them. */
  topic: string | null;
  query: string | null;
  /**
   * Id of the last list on the page before, or null for the first page. The
   * feed of people you follow carries a pair of values here instead -- see
   * `cursorOf` for why one document cannot resume several queries.
   */
  after: string | null;
  sort: Sort;
  /** Only from the authors this person follows. */
  following: boolean;
}

/**
 * A short page is the last one. A full page might be, and costs one empty
 * fetch to find out -- cheaper than counting the collection every time.
 */
export function nextCursor(pageIds: string[], pageSize: number = FEED_PAGE_SIZE): string | null {
  return pageIds.length === pageSize ? pageIds[pageIds.length - 1] : null;
}

/**
 * The fields the feed's lists must equal. A topic decides its lists' section
 * itself, so a section asked with one is not asked: the website sends both,
 * the app only the topic, and both are shown the same lists, on the indexes
 * the topic has of its own.
 */
export function feedEqualities(filters: Pick<FeedFilters, "category" | "author" | "topic">): [field: string, value: string][] {
  return [
    ...(filters.category && !filters.topic ? [["category", filters.category] as [string, string]] : []),
    ...(filters.author ? [["authorUid", filters.author] as [string, string]] : []),
    ...(filters.topic ? [["topicId", filters.topic] as [string, string]] : []),
  ];
}

async function readFeed(response: Response, identity: Identity, filters: FeedFilters): Promise<void> {
  if (filters.following) {
    return await readFollowingFeed(response, identity, filters);
  }
  const collection = getFirestore().collection(PUBLISHED);
  let query: FirebaseFirestore.Query = collection;
  for (const [field, value] of feedEqualities(filters)) {
    query = query.where(field, "==", value);
  }

  // A search goes by the lists' titles and then by their topics' names (src/listSearch.ts).
  const search = searchQueryOf(filters.query);
  if (filters.query !== null && search === null) {
    response.setHeader("Cache-Control", "no-store");
    response.status(200).json({ lists: [], nextCursor: null });
    return;
  }
  // Popular since 17.12.2026: the daily score and its ties, one stored key (src/feedMarks.ts), once the
  // score has run; before that, and if its index is not built yet, the takes, newest first (23.11.2026).
  let byKey = filters.sort === "popular" && search === null && (await popularOrderReady());
  const orderOf = (keyed: boolean) =>
    filters.sort === "popular"
      ? keyed
        ? query.orderBy("popularKey", "desc")
        : query.orderBy("takeCount", "desc").orderBy("updatedAt", "desc")
      : query.orderBy("updatedAt", "desc");
  let ordered = orderOf(byKey);

  // The cursor is the last id of the page before. Reading that document
  // back costs one read and lets Firestore resume from it under either
  // ordering, ties included, which a bare field value cannot do.
  const previous = filters.after ? await collection.doc(filters.after).get() : null;
  if (previous) {
    if (!previous.exists) {
      // Taken down between pages. Saying so beats silently starting again
      // from the top and repeating everything the reader has seen.
      response.status(409).json({ error: "That page is gone", code: "CURSOR_GONE" });
      return;
    }
    // A list the score has not keyed yet cannot be resumed from in its order: the takes' order, this once.
    if (byKey && previous.get("popularKey") === undefined) {
      byKey = false;
      ordered = orderOf(false);
    }
    if (!search) ordered = ordered.startAfter(previous);
  }

  // Filtered here rather than in the query: a `where` would need a composite
  // index for every combination of category, author and ordering, and lists
  // stored before `anonymous` existed lack the field an equality would need.
  // An anonymous list stays off its author's page, where the page's name
  // would be its author's; everywhere else it goes out by nobody.
  // The owner's top (src/feedTop.ts) comes first on the first page and nowhere further down.
  const top = await feedTopFor(filters, search !== null);
  const topIds = new Set(top.map((doc) => doc.id));
  // The Community feed with no filter is the home page: a list kept off it is only in its section, topic,
  // search, Following, its author's page and by its address (src/feedMarks.ts, 17.12.2026).
  const home = isHomeFeed(filters, search !== null);
  const shown = (doc: FirebaseFirestore.QueryDocumentSnapshot) => {
    const data = doc.data() as StoredList;
    return (
      !topIds.has(doc.id) &&
      inFeeds(data) &&
      !(home && data.offHome === true) &&
      !(filters.author !== null && (isAnonymous(data) || data.authorUid !== filters.author))
    );
  };
  const fill = (from: FirebaseFirestore.Query) =>
    fillVisible(async (last) => (await (last ? from.startAfter(last) : from).limit(FEED_PAGE_SIZE).get()).docs, shown, FEED_PAGE_SIZE);
  let page: Awaited<ReturnType<typeof fill>>;
  try {
    page = search
      ? await searchListsPage({ lists: query, search, section: filters.category, topic: filters.topic, after: previous, shown, pageSize: FEED_PAGE_SIZE })
      : await fill(ordered);
  } catch (error) {
    if (!byKey || (error as { code?: unknown }).code !== 9) throw error;
    // An index still building: the order before the score, this once.
    console.warn("Popular read by takes: the score's index is not ready", error);
    ordered = previous ? orderOf(false).startAfter(previous) : orderOf(false);
    page = await fill(ordered);
  }
  const firstTop = filters.after ? [] : top;
  const followed = await followsAmong(identity, [...firstTop, ...page.rows].map((doc) => doc.data() as StoredList));

  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({
    lists: [
      ...firstTop.map((doc) => ({ ...toSummary(doc.id, doc.data() as StoredList, identity, followed), featured: true })),
      ...page.rows.map((doc) => toSummary(doc.id, doc.data() as StoredList, identity, followed)),
    ],
    nextCursor: page.next?.id ?? null,
  });
}

/**
 * The owner's top lists this feed gives first (src/feedTop.ts): every one in the Community feed under
 * either sort, those of a section in that section's feed, none for an author, a topic or a search.
 * A list out of the feed (under review, waiting, withdrawn, taken down) is left out until it is back.
 */
async function feedTopFor(filters: FeedFilters, searching: boolean): Promise<FirebaseFirestore.DocumentSnapshot[]> {
  if (searching || filters.author || filters.topic) return [];
  const entries = activeFeedTop(await readFeedTop(), Date.now());
  if (entries.length === 0) return [];
  const db = getFirestore();
  const docs = await db.getAll(...entries.map((entry) => db.collection(PUBLISHED).doc(entry.id)));
  return docs.filter((doc) => {
    if (!doc.exists) return false;
    const data = doc.data() as StoredList;
    // Kept off the home page is never on top, in any section (17.12.2026).
    return inFeeds(data) && data.offHome !== true && (filters.category === null || data.category === filters.category);
  });
}

/** The Community feed with no section, topic, author or search: the home page's (17.12.2026). */
export function isHomeFeed(filters: Pick<FeedFilters, "category" | "author" | "topic">, searching: boolean): boolean {
  return !searching && filters.category === null && filters.author === null && filters.topic === null;
}

let popularReady: { atMs: number; ready: boolean } | null = null;

/** Whether the daily score has run once, so every list carries its key; read at most once a minute. */
async function popularOrderReady(nowMs: number = Date.now()): Promise<boolean> {
  // Under the demo emulators every time, as the feed's top: another worker's copy may be a run behind.
  if (popularReady && nowMs - popularReady.atMs < 60_000 && !isDemoEmulator()) return popularReady.ready;
  const ready = (await getFirestore().doc(POPULAR_RUN).get()).get("ready") === true;
  popularReady = { atMs: nowMs, ready };
  return ready;
}

/**
 * `GET /lists?fresh=1`: the row of people's new lists above Popular (src/freshRow.ts). The newest
 * publications of the last FRESH_DAYS days, by `publishedAt`, which republishing never moves; then
 * the rules, then a turn for each author. No pages; the clients put up to four on top of Popular, from one.
 */
/** The lists of New, in their order (src/freshRow.ts); lists taken out of New or kept off the home page are not among them. */
async function freshRowDocs(): Promise<{ authorUid: string; doc: FirebaseFirestore.QueryDocumentSnapshot }[]> {
  const db = getFirestore();
  const since = Timestamp.fromMillis(Date.now() - FRESH_DAYS * 24 * 60 * 60 * 1000);
  // Page by page through the window: a batch of house lists published at once must not hide people's.
  const ordered = db.collection(PUBLISHED).where("publishedAt", ">=", since).orderBy("publishedAt", "desc");
  const eligible: FirebaseFirestore.QueryDocumentSnapshot[] = [];
  let last: FirebaseFirestore.QueryDocumentSnapshot | null = null;
  for (let page = 0; page < FRESH_PAGES; page++) {
    const docs: FirebaseFirestore.QueryDocumentSnapshot[] = (await (last ? ordered.startAfter(last) : ordered).limit(FRESH_READ).get()).docs;
    eligible.push(...docs.filter((doc) => freshEligible(doc.data() as StoredList)));
    if (docs.length < FRESH_READ) break;
    last = docs[docs.length - 1]!;
  }
  const authors = [...new Set(eligible.map((doc) => doc.get("authorUid") as string))];
  const bans = authors.length === 0 ? [] : await db.getAll(...authors.map((uid) => db.collection(BANS).doc(uid)));
  const nowMs = Date.now();
  const banned = new Set(bans.filter((doc) => doc.exists && isBanned(doc.data() as Ban, nowMs)).map((doc) => doc.id));
  return freshRow(eligible.filter((doc) => !banned.has(doc.get("authorUid") as string)).map((doc) => ({ authorUid: doc.get("authorUid") as string, doc })));
}

async function readFreshRow(response: Response, identity: Identity): Promise<void> {
  const row = await freshRowDocs();
  const followed = await followsAmong(identity, row.map((one) => one.doc.data() as StoredList));
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({ lists: row.map((one) => toSummary(one.doc.id, one.doc.data() as StoredList, identity, followed)) });
}

/**
 * Firestore answers `in` with at most thirty values, so this is several
 * queries merged, and the cursor is a pair of values rather than a document:
 * every run has to be resumed from the same place.
 */
async function readFollowingFeed(response: Response, identity: Identity, filters: FeedFilters): Promise<void> {
  const [authors, topics, sections] = await Promise.all([
    followedBy(identity.uid),
    followedTopicIds(identity.uid),
    followedSectionIds(identity.uid),
  ]);
  if (authors.length === 0 && topics.length === 0 && sections.length === 0) {
    // Not an error and not an empty feed: an answer the screen can say
    // something useful about, which "no lists" on its own cannot.
    response.setHeader("Cache-Control", "no-store");
    response.status(200).json({ lists: [], nextCursor: null, followingNobody: true });
    return;
  }

  const cursor = readCursor(filters.after);
  const followed = identity.isAnonymous ? null : new Set(authors);
  // People, topics and sections are sets of runs over the same page; a list
  // reached more than one way comes out once.
  const sectionRun = followedSectionRun(sections, filters.category);
  const runs = await Promise.all([
    ...chunked(authors).map((run) => followedRun("authorUid", run, filters, cursor, identity, followed)),
    ...chunked(topics).map((run) => followedRun("topicId", run, filters, cursor, identity, followed)),
    ...chunked(sectionRun).map((run) => followedRun("category", run, filters, cursor, identity, followed)),
  ]);
  const page = mergePages(runs, filters.sort, FEED_PAGE_SIZE);

  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({
    lists: page.map((one) => one.summary),
    nextCursor: cursorOf(page, FEED_PAGE_SIZE, filters.sort),
  });
}

interface FeedRow {
  id: string;
  updatedAt: number;
  takeCount: number;
  summary: ReturnType<typeof toSummary>;
}

/**
 * One run of up to thirty authors or topics, ordered the way the whole page
 * will be. A topic run narrows by category after reading: the index for that
 * combination was not worth keeping for a filter nobody has asked for yet.
 */
async function followedRun(
  field: "authorUid" | "topicId" | "category",
  values: string[],
  filters: FeedFilters,
  cursor: Cursor | null,
  reader: ListReader,
  followed: ReadonlySet<string> | null,
): Promise<FeedRow[]> {
  let query: FirebaseFirestore.Query = getFirestore()
    .collection(PUBLISHED)
    .where(field, "in", values);
  if (filters.category && field === "authorUid") {
    query = query.where("category", "==", filters.category);
  }

  const by = filters.sort === "popular" ? "takeCount" : "updatedAt";
  // Ties break on the document id, so two lists saved in the same millisecond
  // always come back in the same order. A page boundary that wobbles repeats a
  // list or skips one.
  let ordered = query.orderBy(by, "desc").orderBy(FieldPath.documentId());
  if (cursor) {
    const value = by === "updatedAt" ? Timestamp.fromMillis(cursor.value) : cursor.value;
    ordered = ordered.startAfter(value, cursor.id);
  }

  // An anonymous list never reaches anybody for following its author; by a
  // topic or a section it still may, by nobody.
  const shown = (doc: FirebaseFirestore.QueryDocumentSnapshot) => {
    const data = doc.data() as StoredList;
    const inCategory = filters.category === null || field !== "topicId" || data.category === filters.category;
    return inFeeds(data) && inCategory && !(field === "authorUid" && isAnonymous(data));
  };
  const page = await fillVisible(
    async (last) => (await (last ? ordered.startAfter(last) : ordered).limit(FEED_PAGE_SIZE).get()).docs,
    shown,
    FEED_PAGE_SIZE,
  );
  return page.rows
    .map((doc) => {
      const data = doc.data() as StoredList;
      return {
        id: doc.id,
        updatedAt: data.updatedAt?.toMillis() ?? 0,
        takeCount: data.takeCount ?? 0,
        summary: toSummary(doc.id, data, reader, followed),
      };
    });
}

/** The topics this person follows, at most as many as one page will draw from. */
async function followedTopicIds(uid: string): Promise<string[]> {
  const snapshot = await getFirestore()
    .collection(TOPIC_FOLLOWS)
    .where("follower", "==", uid)
    .limit(MAX_FOLLOWING)
    .get();
  return snapshot.docs.map((doc) => doc.get("topicId") as string);
}

/** The sections this person follows, at most as many as one page will draw from. */
async function followedSectionIds(uid: string): Promise<string[]> {
  const snapshot = await getFirestore()
    .collection(SECTION_FOLLOWS)
    .where("follower", "==", uid)
    .limit(MAX_FOLLOWING)
    .get();
  return snapshot.docs.map((doc) => doc.get("section") as string);
}

/**
 * Which of a page's authors a signed-in reader follows: one document per
 * author on the page, at most a page of them; nothing for a guest, who follows nobody.
 */
async function followsAmong(identity: Identity, lists: readonly StoredList[]): Promise<Set<string> | null> {
  if (identity.isAnonymous) return null;
  const authors = authorsToAsk(lists, identity);
  if (authors.length === 0) return new Set();
  const db = getFirestore();
  const docs = await db.getAll(...authors.map((author) => db.collection(FOLLOWS).doc(followId(identity.uid, author))));
  return new Set(authors.filter((_, at) => docs[at].exists));
}

/** Whom this person follows, at most as many as one page will draw from. */
async function followedBy(uid: string): Promise<string[]> {
  const snapshot = await getFirestore()
    .collection(FOLLOWS)
    .where("follower", "==", uid)
    .limit(MAX_FOLLOWING)
    .get();
  return snapshot.docs.map((doc) => doc.get("author") as string);
}

/**
 * Whom this person follows, each with the name and face their newest list
 * carries. Read wide on purpose: a manage screen is opened rarely, and an
 * author whose lists are all old must still come back with a name.
 */
async function readFollowing(response: Response, identity: Identity): Promise<void> {
  const db = getFirestore();
  const [followed, topicIds, sectionIds] = await Promise.all([
    followedBy(identity.uid),
    followedTopicIds(identity.uid),
    followedSectionIds(identity.uid),
  ]);
  const [pages, topicDocs, approved, numbers] = await Promise.all([
    Promise.all(
      chunked(followed).map((authors) =>
        db.collection(PUBLISHED).where("authorUid", "in", authors).orderBy("updatedAt", "desc").limit(MAX_FOLLOWING).get(),
      ),
    ),
    topicIds.length > 0 ? db.getAll(...topicIds.map((id) => db.collection(TOPICS).doc(id))) : Promise.resolve([]),
    approvedSections(),
    currentStats(),
  ]);
  const lists = pages.flatMap((page) => page.docs.map((doc) => doc.data() as StoredList));
  const topics = topicDocs
    .filter((doc) => doc.exists)
    .map((doc) => toTopic(doc.id, doc.data() as StoredTopic, true, { uid: identity.uid, staff: false }));
  // In the order the tiles are drawn; one approved a moment ago elsewhere goes last until this instance knows it.
  const known = new Map(approved.map((one) => [one.id, one]));
  const ordered = [
    ...orderSections(sectionIds.flatMap((id) => known.get(id) ?? []), new Set(), activityOf(numbers)).map((one) => one.id),
    ...sectionIds.filter((id) => !known.has(id)),
  ];
  const sections = ordered.map((id) => ({ id, followerCount: numbers.stats.get(id)?.followerCount ?? 0 }));
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({ authors: followedAuthors(followed, lists), topics, sections });
}

/**
 * A section as stored. Every field is written when the document is made, so
 * the defaults in `sectionRecord` only guard against a document edited by hand.
 */
interface StoredSection {
  name?: string;
  names?: Record<string, string>;
  icon?: string;
  picture?: SectionPicture | null;
  tint?: ColourPair;
  topicBg?: ColourPair;
  topicIcon?: ColourPair;
  status?: SectionStatus;
  builtIn?: boolean;
  hidden?: boolean;
  rank?: number | null;
  fileUnder?: string | null;
  mergedInto?: string | null;
  mergedTopicId?: string | null;
  proposerUid?: string | null;
  proposerName?: string | null;
  proposalPicture?: string | null;
  proposalPictureUrl?: string | null;
  pictureFocus?: CoverFocus | null;
  palette?: string[];
  unfinished?: boolean;
  decidedAs?: string | null;
  declineNote?: string | null;
  dismissedAt?: FirebaseFirestore.Timestamp | null;
  withdrawn?: boolean;
  tintChosen?: boolean;
  createdAt?: FirebaseFirestore.Timestamp;
  approvedAt?: FirebaseFirestore.Timestamp | null;
  decidedAt?: FirebaseFirestore.Timestamp | null;
  decidedBy?: string | null;
}

function sectionRecord(id: string, data: StoredSection): SectionRecord {
  const derived = data.tint ? coloursFromTint(data.tint.light) : NEUTRAL_COLOURS;
  return {
    id,
    name: data.name ?? id,
    names: data.names ?? {},
    icon: data.icon ?? DEFAULT_ICON,
    picture: data.picture ?? null,
    tint: data.tint ?? derived.tint,
    topicBg: data.topicBg ?? derived.topicBg,
    topicIcon: data.topicIcon ?? derived.topicIcon,
    status: data.status ?? "pending",
    builtIn: data.builtIn === true,
    hidden: data.hidden === true,
    rank: data.rank ?? null,
    fileUnder: data.fileUnder ?? null,
    mergedInto: data.mergedInto ?? null,
    mergedTopicId: data.mergedTopicId ?? null,
    proposerUid: data.proposerUid ?? null,
    proposerName: data.proposerName ?? null,
    proposalPicture: data.proposalPicture ?? null,
    proposalPictureUrl: data.proposalPictureUrl ?? null,
    ...(data.pictureFocus ? { pictureFocus: data.pictureFocus } : {}),
    palette: data.palette ?? [],
    unfinished: data.unfinished === true,
    decidedAs: TOPIC_DECISIONS.find((one) => one === data.decidedAs) ?? null,
    declineNote: data.declineNote ?? null,
    dismissed: data.dismissedAt != null,
    withdrawn: data.withdrawn === true,
    tintChosen: data.tintChosen === true,
    createdAtMs: data.createdAt?.toMillis() ?? 0,
    approvedAtMs: data.approvedAt?.toMillis() ?? null,
    decidedAtMs: data.decidedAt?.toMillis() ?? null,
    decidedBy: data.decidedBy ?? null,
  };
}

const timestampOf = (ms: number | null) => (ms === null ? null : Timestamp.fromMillis(ms));

function newSectionDocument(record: SectionRecord): Record<string, unknown> {
  return {
    name: record.name,
    names: record.names,
    icon: record.icon,
    picture: record.picture,
    tint: record.tint,
    topicBg: record.topicBg,
    topicIcon: record.topicIcon,
    status: record.status,
    builtIn: record.builtIn,
    hidden: record.hidden,
    rank: record.rank,
    fileUnder: record.fileUnder,
    mergedInto: record.mergedInto,
    mergedTopicId: record.mergedTopicId,
    proposerUid: record.proposerUid,
    proposerName: record.proposerName,
    proposalPicture: record.proposalPicture,
    proposalPictureUrl: record.proposalPictureUrl,
    ...(record.pictureFocus ? { pictureFocus: record.pictureFocus } : {}),
    palette: record.palette,
    unfinished: record.unfinished,
    declineNote: record.declineNote,
    dismissedAt: null,
    withdrawn: record.withdrawn,
    tintChosen: record.tintChosen,
    createdAt: Timestamp.fromMillis(record.createdAtMs),
    approvedAt: timestampOf(record.approvedAtMs),
    decidedAt: timestampOf(record.decidedAtMs),
    decidedBy: record.decidedBy,
  };
}

/** Firestore's code for a document `create` found already there. */
const ALREADY_EXISTS = 6;
const alreadyExists = (error: unknown) => (error as { code?: unknown } | null)?.code === ALREADY_EXISTS;

/**
 * The built-ins are ordinary documents, made the first time one is missed.
 * Seeding rather than migrating: `create` writes only what is absent, and
 * leaves alone anything a moderator has changed since.
 */
async function seedBuiltIns(ids: readonly string[]): Promise<SectionRecord[]> {
  const sections = getFirestore().collection(SECTIONS);
  return await Promise.all(
    BUILT_IN_SECTIONS.filter((one) => ids.includes(one.id)).map(async (builtIn) => {
      const record = builtInRecord(builtIn);
      try {
        await sections.doc(builtIn.id).create(newSectionDocument(record));
        return record;
      } catch (error) {
        if (!alreadyExists(error)) throw error;
        const doc = await sections.doc(builtIn.id).get();
        return sectionRecord(doc.id, doc.data() as StoredSection);
      }
    }),
  );
}

async function withBuiltIns(records: SectionRecord[], wanted: readonly string[] = BUILT_IN_SECTION_IDS): Promise<SectionRecord[]> {
  const missing = wanted.filter((id) => BUILT_IN_SECTION_IDS.includes(id) && !records.some((one) => one.id === id));
  return missing.length === 0 ? records : [...records, ...(await seedBuiltIns(missing))];
}

async function readSectionsWhere(statuses: readonly SectionStatus[]): Promise<SectionRecord[]> {
  const snapshot = await getFirestore().collection(SECTIONS).where("status", "in", [...statuses]).get();
  const records = await withBuiltIns(snapshot.docs.map((doc) => sectionRecord(doc.id, doc.data() as StoredSection)));
  return records.filter((one) => statuses.includes(one.status));
}

/** Every section there is, read fresh: for comparing names, picking ids and the moderators' history. */
async function readAllSections(): Promise<SectionRecord[]> {
  const snapshot = await getFirestore().collection(SECTIONS).get();
  return await withBuiltIns(snapshot.docs.map((doc) => sectionRecord(doc.id, doc.data() as StoredSection)));
}

/** Read fresh rather than from the cache: whatever is decided here must not act on a section as it was. */
async function readSectionsById(ids: readonly string[]): Promise<Map<string, SectionRecord>> {
  const wanted = [...new Set(ids.filter(isSectionId))];
  if (wanted.length === 0) return new Map();
  const db = getFirestore();
  const docs = await db.getAll(...wanted.map((id) => db.collection(SECTIONS).doc(id)));
  const found = docs.filter((doc) => doc.exists).map((doc) => sectionRecord(doc.id, doc.data() as StoredSection));
  return new Map((await withBuiltIns(found, wanted)).map((one) => [one.id, one]));
}

async function readSectionById(id: string): Promise<SectionRecord | null> {
  return (await readSectionsById([id])).get(id) ?? null;
}

async function proposedBy(uid: string): Promise<SectionRecord[]> {
  const snapshot = await getFirestore().collection(SECTIONS).where("proposerUid", "==", uid).get();
  return snapshot.docs.map((doc) => sectionRecord(doc.id, doc.data() as StoredSection));
}

/** The ids of whichever of these sections new lists and topics may go into. */
function openSectionIds(sections: readonly (SectionRecord | null)[]): Set<string> {
  return new Set(sections.filter((one): one is SectionRecord => one !== null && isOpen(one)).map((one) => one.id));
}

/**
 * A name's reservation: one document per compared form of a name, so two
 * sections claiming the same name at the same moment meet in one document
 * and one of them loses. Hashed, because a name may hold characters a
 * document id may not.
 */
function reservationRef(key: string): FirebaseFirestore.DocumentReference {
  return getFirestore().collection(SECTION_NAMES).doc(createHash("sha256").update(key).digest("hex"));
}

/** Inside a transaction: which section other than `self` already holds one of these names. Reads only. */
async function reservedBy(
  transaction: FirebaseFirestore.Transaction,
  names: readonly string[],
  self: string | null,
): Promise<string | null> {
  const keys = [...new Set(names.map(nameKey))];
  if (keys.length === 0) return null;
  const docs = await transaction.getAll(...keys.map(reservationRef));
  const reservations = docs
    .filter((doc) => doc.exists)
    .map((doc) => ({ key: doc.get("key") as string, sectionId: doc.get("sectionId") as string }));
  const holderIds = [...new Set(reservations.map((one) => one.sectionId))].filter((id) => id !== self && isSectionId(id));
  const sections = getFirestore().collection(SECTIONS);
  const holders = holderIds.length === 0 ? [] : await transaction.getAll(...holderIds.map((id) => sections.doc(id)));
  const known = new Map(
    holders.filter((doc) => doc.exists).map((doc) => [doc.id, sectionRecord(doc.id, doc.data() as StoredSection)]),
  );
  return reservationClash(keys, reservations, known, self);
}

function reserveNames(transaction: FirebaseFirestore.Transaction, names: readonly string[], sectionId: string): void {
  for (const key of new Set(names.map(nameKey))) {
    transaction.set(reservationRef(key), { key, sectionId, reservedAt: FieldValue.serverTimestamp() });
  }
}

/** Inside a transaction: the first id for this name that no document has, read rather than assumed. */
async function freeSectionId(
  transaction: FirebaseFirestore.Transaction,
  name: string,
  known: readonly string[],
): Promise<string> {
  const taken = new Set(known);
  for (let attempt = 1; ; attempt++) {
    const id = pickSectionId(name, taken, () => base36Of(randomBytes(8)));
    if (!(await transaction.get(getFirestore().collection(SECTIONS).doc(id))).exists) return id;
    if (attempt >= SECTION_ID_ATTEMPTS) throw new Error(`No free section id for ${id}`);
    taken.add(id);
  }
}

/**
 * Which of the owner's and moderators' edits the order screen was drawn
 * from. Saving the order names it, and a save drawn from an older one is
 * refused rather than undoing somebody else's work.
 */
const sectionsConfig = () => getFirestore().collection(CONFIG).doc(SECTIONS_CONFIG);

async function readSectionsVersion(): Promise<number> {
  const config = await sectionsConfig().get();
  return (config.get("version") as number | undefined) ?? 0;
}

async function bumpSectionsVersion(): Promise<void> {
  await sectionsConfig().set({ version: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
}

interface StatsRead {
  readAtMs: number;
  stats: Map<string, SectionStats>;
}

/**
 * The approved sections and their counts change slowly and every reader asks
 * for the same ones, so they are read once in a while, not per request. So
 * are the names already taken, which a name check reads on every keystroke.
 * A change on this instance forgets what it touched.
 */
const approvedSectionsCache = new TimedCache<SectionRecord[]>(SECTIONS_TTL_MS);
const claimedSectionsCache = new TimedCache<SectionRecord[]>(SECTIONS_TTL_MS);
const sectionStats = new TimedCache<StatsRead>(SECTION_STATS_TTL_MS);

async function approvedSections(): Promise<SectionRecord[]> {
  return await approvedSectionsCache.get(() => readSectionsWhere(["approved"]));
}

/**
 * Where every instance learns that lists moved into or out of a section
 * (Content's report of 15.11.2026: Sport said 8 for ten minutes after its
 * ninth list): the routes that publish, withdraw, hide, move or settle lists
 * write the moment, and an instance whose counts are older reads them again.
 */
const SECTION_COUNTS = "config/sectionCounts";
/** The stamp the kept counts were read under: another instance's change writes a new one. */
let countsStamp: number | undefined;
async function currentStats(): Promise<StatsRead> {
  // One small read on every counts read, so a list moved on any instance shows on every one at once.
  const stamp = await getFirestore().doc(SECTION_COUNTS).get().then((doc) => doc.get("changes") as unknown, () => undefined);
  const known = typeof stamp === "number" ? stamp : undefined;
  if (known !== undefined && known !== countsStamp) sectionStats.invalidate();
  return await sectionStats.get(async () => {
    const sections = await approvedSections();
    const stats = await Promise.all(sections.map((one) => readOneSection(one.id)));
    if (known !== undefined) countsStamp = known;
    return { readAtMs: Date.now(), stats: new Map(stats.map((one) => [one.id, one])) };
  });
}
export function movesLists(method: string, segments: readonly string[], verb: string | null, aboutAPerson: boolean): boolean {
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return false;
  // Push tokens, the owner's push and the feed's top move no list between sections (11.12.2026).
  if (segments[0] === PUSH_PATH || segments[0] === SEARCH_WAIT_PATH || (segments[0] === ADMIN_PATH && [ADMIN_PUSH_PATH, FEED_TOP_PATH, ADMIN_SEARCH_WAITS_PATH, "marks", "kept-out", "list-stats", "popular", "picture-checks"].includes(segments[1] ?? ""))) return false;
  if ([TOPICS_PATH, EDITORIAL_PATH, SECTIONS_PATH, ADMIN_PATH].includes(segments[0] ?? "")) return true;
  if (segments.length > 0 && [PICTURES_PATH, SEARCH_MISSES_PATH, MODERATORS_PATH, BANS_PATH, "classify"].includes(segments[0]!)) return false;
  if (segments[1] === RANKINGS_PATH || segments[1] === SHARED_CARDS_PATH || segments[1] === NOTES_PATH || aboutAPerson || verb === "taken") return false;
  return method === "POST" || method === "PUT" || method === "DELETE";
}

/**
 * When the request answers 2xx, the moment is written to [SECTION_COUNTS]
 * before the answer leaves (an instance may get no CPU once it has answered),
 * and this instance forgets its counts at once.
 */
function noteSectionCountsAfter(response: Response): void {
  const end = response.end;
  response.end = function (this: Response, ...args: unknown[]) {
    response.end = end;
    const send = () => (end as (...rest: unknown[]) => Response).apply(this, args);
    if (response.statusCode < 200 || response.statusCode >= 300) return send();
    sectionStats.invalidate();
    void getFirestore().doc(SECTION_COUNTS).set({ changes: FieldValue.increment(1), changedAtMs: Date.now() }, { merge: true }).catch(() => undefined).finally(send);
    return this;
  } as typeof response.end;
}

function forgetSections(): void {
  approvedSectionsCache.invalidate();
  claimedSectionsCache.invalidate();
  sectionStats.invalidate();
}

function activityOf(read: StatsRead): (id: string) => number {
  return (id) => read.stats.get(id)?.lists30d ?? 0;
}

/** A section approved since the counts were read has none yet in them, so it is counted on its own. */
async function statsOf(id: string): Promise<SectionStats> {
  return (await currentStats()).stats.get(id) ?? (await readOneSection(id));
}

async function countWhere(collection: string, field: string, value: string): Promise<number> {
  const counted = await getFirestore().collection(collection).where(field, "==", value).count().get();
  return counted.data().count;
}

const waitingCount = (id: string) => countWhere(PUBLISHED, "proposedSection", id);

/**
 * Everything under lists/sections: the list and one section, a name check,
 * following one, proposing and taking a proposal back, and the calls of the
 * owner and the moderators.
 */
async function routeSections(
  method: string,
  rest: string[],
  query: Record<string, unknown>,
  body: unknown,
  response: Response,
  identity: Identity,
): Promise<void> {
  const [first = "", second = ""] = rest;
  if (rest.length <= 2) {
    if (first === "" && method === "GET") return await readSections(response, identity);
    if (first === "" && method === "POST") return await createSection(response, identity, body);
    if (first === NAME_CHECK_PATH && second === "" && method === "GET") return await checkSectionName(response, query);
    if (first === QUEUE_PATH && second === "" && method === "GET") return await readSectionQueue(response, identity);
    if (first === ORDER_PATH && second === "" && method === "PUT") return await putSectionOrder(response, identity, body);
    if (first === PROPOSALS_PATH) {
      if (second === "" && method === "GET") return await readProposalAllowance(response, identity);
      if (second === "" && method === "POST") return await proposeSection(response, identity, body);
      if (second !== "" && method === "DELETE") return await withdrawProposal(response, identity, second);
    } else if (first !== "") {
      if (second === "" && method === "GET") return await readSection(response, identity, first);
      if (second === "" && method === "PATCH") return await editSection(response, identity, first, body);
      if (second === "" && method === "DELETE") return await deleteSection(response, identity, first);
      if (second === FOLLOW && method === "POST") return await followSection(response, identity, first);
      if (second === FOLLOW && method === "DELETE") return await unfollowSection(response, identity, first);
      if (second === APPROVE_AS_TOPIC && method === "POST") return await approveAsTopic(response, identity, first, body);
      if (second === MERGE_INTO_TOPIC && method === "POST") return await mergeIntoTopic(response, identity, first, body);
      const action = SECTION_ACTIONS.find((known) => known === second);
      if (action && method === "POST") return await settleSection(response, identity, first, action, body);
    }
  }
  response.status(404).json({ error: "No such route", code: "NOT_FOUND" });
}

/** The caller's role, or the refusal already sent when it is not one this call wants. */
async function roleFor(response: Response, identity: Identity, call: SectionCall): Promise<Role | null> {
  const role = await roleOf(identity);
  if (mayCall(role, call)) return role;
  response.status(403).json({
    error: "Not yours",
    code: "NOT_YOURS",
    ...(role === null ? {} : { detail: "owner_only" }),
  });
  return null;
}

/**
 * The approved sections in the order every client draws them, then the
 * caller's own proposals. The owner and moderators also get the hidden
 * sections and every proposal, decline and merge there has been, and the
 * version the order screen saves against.
 */
async function readSections(response: Response, identity: Identity): Promise<void> {
  const role = await roleOf(identity);
  const staff = role !== null;
  const [cached, numbers, followed, others, version] = await Promise.all([
    staff ? [] : approvedSections(),
    currentStats(),
    followedSectionIds(identity.uid),
    staff ? readAllSections() : identity.isAnonymous ? [] : proposedBy(identity.uid),
    staff ? readSectionsVersion() : null,
  ]);
  // What was read fresh wins over the cache: their own section approved a
  // moment ago on another instance is theirs to see now.
  const approved = new Map(cached.map((one) => [one.id, one]));
  others.filter((one) => one.status === "approved").forEach((one) => approved.set(one.id, one));

  const viewer: Viewer = { uid: identity.uid, moderator: staff };
  const { tiles, proposals } = sectionsListedFor(viewer, [...approved.values()], others);
  const waiting = await Promise.all(proposals.map((one) => (one.status === "pending" ? waitingCount(one.id) : 0)));
  const following = new Set(followed);
  const sections = [
    ...orderSections(tiles, following, activityOf(numbers)).map((one) =>
      sectionView(one, viewer, numbers.stats.get(one.id) ?? noStats(one.id), following.has(one.id)),
    ),
    ...proposals.map((one, at) => sectionView(one, viewer, noStats(one.id), false, waiting[at])),
  ];
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({ sections, updatedAt: numbers.readAtMs, version, role });
}

/**
 * Four counts and their under-review parts: Firestore cannot count "not true"
 * over documents that lack the field, and nearly every list lacks it, so the
 * hidden ones are counted and subtracted.
 */
async function readOneSection(id: string): Promise<SectionStats> {
  const db = getFirestore();
  const lists = db.collection(PUBLISHED).where("category", "==", id);
  const hidden = lists.where("underReview", "==", true);
  const week = Timestamp.fromMillis(Date.now() - NEW_WINDOW_MS);
  const month = Timestamp.fromMillis(Date.now() - ACTIVITY_WINDOW_MS);
  const [all, allHidden, recent, recentHidden, active, activeHidden, followers, collage] = await Promise.all([
    lists.count().get(),
    hidden.count().get(),
    lists.where("updatedAt", ">=", week).count().get(),
    hidden.where("updatedAt", ">=", week).count().get(),
    lists.where("updatedAt", ">=", month).count().get(),
    hidden.where("updatedAt", ">=", month).count().get(),
    db.collection(SECTION_FOLLOWS).where("section", "==", id).count().get(),
    readCollage(id),
  ]);
  return {
    id,
    listCount: countWithout(all.data().count, allHidden.data().count),
    lists30d: countWithout(active.data().count, activeHidden.data().count),
    newThisWeek: countWithout(recent.data().count, recentHidden.data().count),
    followerCount: followers.data().count,
    collage,
  };
}

/** The pictures of a section's most taken lists that may speak for it; see `pickCollage`. */
async function readCollage(id: string): Promise<string[]> {
  const db = getFirestore();
  const top = await db
    .collection(PUBLISHED)
    .where("category", "==", id)
    .orderBy("takeCount", "desc")
    .limit(COLLAGE_READ)
    .get();
  const candidates: CollageCandidate[] = top.docs.map((doc) => {
    const data = doc.data() as StoredList;
    return {
      id: doc.id,
      rankingCount: data.rankingCount ?? 0,
      // Out of the feed is out of the collage: hidden after reports, or waiting for approval.
      underReview: !inFeeds(data),
      coverImageUrl: data.coverImageUrl ?? null,
      previewImages: data.previewImages ?? [],
    };
  });
  const eligible = candidates.filter((one) => !one.underReview && one.rankingCount > 0);
  const open = await Promise.all(
    eligible.map((one) => db.collection(REPORTS).where("listId", "==", one.id).limit(1).get()),
  );
  const reported = new Set(eligible.filter((_, at) => !open[at].empty).map((one) => one.id));
  return pickCollage(candidates, reported);
}

/** Whether a name is free while somebody types it. The proposal itself is checked again, against a fresh read. */
async function checkSectionName(response: Response, query: Record<string, unknown>): Promise<void> {
  const claimed = await claimedSectionsCache.get(() => readSectionsWhere(["approved", "pending"]));
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json(checkName(query.name, claimed));
}

/**
 * One section, for a link or an id a client has not met; see `answerFor` for
 * who is told what. A hidden one still answers: its lists are still
 * reachable by link.
 */
async function readSection(response: Response, identity: Identity, id: string): Promise<void> {
  const found = isSectionId(id) ? await readSectionById(id) : null;
  // The moderators' role is read only when it could change the answer.
  const everybodys =
    found === null ||
    found.status === "approved" ||
    (found.status === "merged" && found.approvedAtMs !== null) ||
    found.proposerUid === identity.uid;
  const viewer: Viewer = { uid: identity.uid, moderator: !everybodys && (await isModeratorNow(identity)) };
  const answer = answerFor(found, viewer);
  if (found === null || answer === "missing") return noSuchSection(response);
  if (answer === "merged") return merged(response, found.mergedInto as string, found.mergedTopicId);
  response.setHeader("Cache-Control", "no-store");
  if (found.status !== "approved") {
    const pending = found.status === "pending";
    const [waiting, clashes] = await Promise.all([
      pending ? waitingCount(id) : 0,
      pending && viewer.moderator ? nameClashesOf([found]) : null,
    ]);
    const view = sectionView(found, viewer, noStats(id), false, waiting);
    response.status(200).json(clashes === null ? view : withClash(view, clashes[0]));
    return;
  }
  const [stats, follow] = await Promise.all([
    statsOf(id),
    getFirestore().collection(SECTION_FOLLOWS).doc(sectionFollowId(identity.uid, id)).get(),
  ]);
  response.status(200).json(sectionView(found, viewer, stats, follow.exists));
}

function noSuchSection(response: Response): void {
  response.status(404).json({ error: "No such section", code: "NOT_FOUND" });
}

function merged(response: Response, into: string, topicId: string | null = null): void {
  response.status(410).json({
    error: "That section was merged into another",
    code: "MERGED",
    detail: into,
    mergedInto: into,
    ...(topicId === null ? {} : { mergedTopicId: topicId }),
  });
}

/**
 * Following is open to anybody signed in, and only to an approved section.
 * There is a ceiling now that there is no longer a fixed nine.
 */
async function followSection(response: Response, identity: Identity, id: string): Promise<void> {
  if (identity.isAnonymous) {
    response.status(403).json({ error: "Sign in to follow", code: "NOT_SIGNED_IN" });
    return;
  }
  const found = isSectionId(id) ? await readSectionById(id) : null;
  if (found !== null && answerFor(found, { uid: identity.uid, moderator: false }) === "merged") {
    return merged(response, found.mergedInto as string);
  }
  if (found?.status !== "approved") return noSuchSection(response);

  const db = getFirestore();
  const ref = db.collection(SECTION_FOLLOWS).doc(sectionFollowId(identity.uid, id));
  const [mine, already] = await Promise.all([
    ref.get(),
    db.collection(SECTION_FOLLOWS).where("follower", "==", identity.uid).count().get(),
  ]);
  if (!mine.exists) {
    if (already.data().count >= MAX_FOLLOWING) {
      response.status(409).json({ error: "Following too many sections", code: "TOO_MANY_FOLLOWING" });
      return;
    }
    await ref.set({ follower: identity.uid, section: id, createdAt: FieldValue.serverTimestamp() });
  }
  response.status(200).json({ following: true });
}

async function unfollowSection(response: Response, identity: Identity, id: string): Promise<void> {
  if (!isSectionId(id)) return noSuchSection(response);
  // Its followers were moved to the section it went into, so that is the one to leave.
  const found = await readSectionById(id);
  if (found !== null && answerFor(found, { uid: identity.uid, moderator: false }) === "merged") {
    return merged(response, found.mergedInto as string);
  }
  await getFirestore().collection(SECTION_FOLLOWS).doc(sectionFollowId(identity.uid, id)).delete();
  response.status(200).json({ following: false });
}

/** Writing about sections takes the same door as publishing: a real account, not banned. */
async function refuseWriter(response: Response, identity: Identity): Promise<boolean> {
  if (identity.isAnonymous) {
    response.status(403).json({ error: "Sign in first", code: "NOT_SIGNED_IN" });
    return true;
  }
  const ban = await readBan(identity);
  if (isBanned(ban, Date.now())) {
    response.status(403).json({ error: "You cannot propose sections at the moment", ...noticeFor(ban) });
    return true;
  }
  return false;
}

type SectionRefusal = ProposalRefusal | EditRefusal | { code: "BAD_PICTURE"; why: PictureRefusal };

/** Every refusal is `{error, code, detail?}`; the older field names ride along for the app's first draft. */
function refuseSection(response: Response, refusal: SectionRefusal): void {
  switch (refusal.code) {
    case "BAD_NAME":
      response.status(400).json({ error: "A section name is one to twenty-four characters", code: refusal.code, detail: refusal.detail });
      return;
    case "NAME_TAKEN":
      response.status(400).json({
        error: "There is a section by that name already",
        code: refusal.code,
        detail: refusal.id,
        id: refusal.id,
      });
      return;
    case "BAD_ICON":
      response.status(400).json({ error: "Pick one of the offered icons", code: refusal.code });
      return;
    case "BAD_FILE_UNDER":
      response.status(400).json({ error: "File the lists under an open section", code: refusal.code });
      return;
    case "BAD_PICTURE":
      response.status(400).json({
        error: "That picture cannot be a section's",
        code: refusal.code,
        detail: refusal.why,
        why: refusal.why,
      });
      return;
    case "TOO_MANY_PENDING":
      response.status(400).json({ error: "Three of your sections are still waiting", code: refusal.code });
      return;
    case "TOO_MANY_PROPOSALS":
      response.status(429).json({ error: "That is enough proposals for one day", code: refusal.code });
      return;
    case "INVALID":
      response.status(400).json({
        error: refusal.detail === "pictureFocus" ? FOCUS_RANGE : refusal.detail,
        code: refusal.code,
        detail: refusal.detail,
      });
      return;
  }
}

function refuseSectionAction(response: Response, reason: SectionActionRefusal): void {
  switch (reason) {
    case "settled":
      response.status(409).json({ error: "That section has been decided already", code: "SETTLED" });
      return;
    case "built_in":
      response.status(409).json({ error: "A built-in section stays", code: "BUILT_IN" });
      return;
    case "no_target":
      response.status(400).json({ error: "Merge into which section?", code: "INVALID", detail: "into" });
      return;
    case "itself":
      response.status(400).json({ error: "A section cannot be merged into itself", code: "INVALID", detail: "into" });
      return;
    case "target_not_approved":
      response.status(400).json({ error: "Merge into an approved section", code: "INVALID", detail: "into" });
      return;
  }
}

/** Vision's colours of a picture, or none when it cannot be asked: a palette is a help, not a condition. */
async function paletteFor(bytes: Buffer): Promise<string[]> {
  try {
    return paletteOf(await realPictureColours(bytes));
  } catch (error) {
    console.warn("No palette for a proposal", error);
    return [];
  }
}

/** How many proposals the caller has waiting and made today, read before a picture is uploaded for one. */
async function readProposalAllowance(response: Response, identity: Identity): Promise<void> {
  if (await refuseWriter(response, identity)) return;
  const db = getFirestore();
  const [mine, used] = await Promise.all([
    db.collection(SECTIONS).where("proposerUid", "==", identity.uid).select("status").get(),
    db.collection(SECTION_PROPOSERS).doc(identity.uid).get(),
  ]);
  const pending = mine.docs.filter((doc) => doc.get("status") === "pending").length;
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json(proposalAllowance(pending, recentProposals(used.get("recent"), Date.now())));
}

type Created = { code: null; record: SectionRecord } | SectionRefusal;

/**
 * A proposal: judged on everything but its picture first, then the picture
 * is measured, then one transaction checks the account's allowance and the
 * name and writes the section; last the picture is copied out of the
 * proposer's folder before the daily sweep can take it.
 */
async function proposeSection(response: Response, identity: Identity, body: unknown): Promise<void> {
  if (await refuseWriter(response, identity)) return;
  const db = getFirestore();
  const allowance = db.collection(SECTION_PROPOSERS).doc(identity.uid);
  const [sections, used] = await Promise.all([readAllSections(), allowance.get()]);
  const decision = decideProposal({ body, callerUid: identity.uid, sections });
  if (!decision.ok) return refuseSection(response, decision);
  // Asked before the download and Vision, so a day's last refusal costs nothing; the transaction asks again.
  if (decideProposalQuota(0, recentProposals(used.get("recent"), Date.now())) !== null) {
    return refuseSection(response, { code: "TOO_MANY_PROPOSALS" });
  }

  const bytes = await readOwnPicture(identity.uid, decision.pictureId);
  const judged = judgePicture(bytes);
  if (!judged.ok || bytes === null) return refuseSection(response, { code: "BAD_PICTURE", why: judged.ok ? "missing" : judged.why });

  const token = randomUUID();
  const bucket = bucketName();
  const palette = await paletteFor(bytes);
  // The account's own document is read and written by every proposal it
  // makes, so two at once are taken one after the other, never side by side.
  const created = await db.runTransaction(async (transaction): Promise<Created> => {
    const now = Date.now();
    const [held, mine] = await Promise.all([
      transaction.get(allowance),
      transaction.get(db.collection(SECTIONS).where("proposerUid", "==", identity.uid)),
    ]);
    const recent = recentProposals(held.get("recent"), now);
    const quota = decideProposalQuota(mine.docs.filter((doc) => doc.get("status") === "pending").length, recent);
    if (quota !== null) return { code: quota };
    const clash = await reservedBy(transaction, [decision.name], null);
    if (clash !== null) return { code: "NAME_TAKEN", id: clash };
    const id = await freeSectionId(transaction, decision.name, sections.map((one) => one.id));
    const path = proposalPath(id, decision.pictureId);
    const record: SectionRecord = {
      ...newSection(id, decision.name, now),
      icon: decision.icon,
      fileUnder: decision.fileUnder,
      proposerUid: identity.uid,
      proposerName: identity.name ?? "Anonymous",
      proposalPicture: path,
      proposalPictureUrl: tokenAddressOf(bucket, path, token),
      ...(decision.pictureFocus ? { pictureFocus: decision.pictureFocus } : {}),
      palette,
    };
    transaction.create(db.collection(SECTIONS).doc(id), newSectionDocument(record));
    reserveNames(transaction, [decision.name], id);
    transaction.set(allowance, { recent: [...recent, now], updatedAt: FieldValue.serverTimestamp() });
    return { code: null, record };
  });
  if (created.code !== null) return refuseSection(response, created);

  const { record } = created;
  try {
    await keepForProposal(record.proposalPicture as string, bytes, CONTENT_TYPES[judged.size.format], token);
  } catch (error) {
    await db.collection(SECTIONS).doc(record.id).delete();
    throw error;
  }
  claimedSectionsCache.invalidate();
  response.status(201).json(sectionView(record, { uid: identity.uid, moderator: false }, noStats(record.id), false));
}

/**
 * The proposer taking a waiting proposal back, or putting away what became
 * of a declined or merged one. Decided in a transaction, like the moderators'
 * words, so whichever comes first stands and the other is told it is too late.
 */
async function withdrawProposal(response: Response, identity: Identity, id: string): Promise<void> {
  if (await refuseWriter(response, identity)) return;
  if (!isSectionId(id)) return noSuchSection(response);
  const db = getFirestore();
  const ref = db.collection(SECTIONS).doc(id);
  const outcome = await db.runTransaction(async (transaction) => {
    const fresh = await transaction.get(ref);
    const section = fresh.exists ? sectionRecord(id, fresh.data() as StoredSection) : null;
    const what = decideWithdrawal(section, identity.uid);
    const putAway = { dismissedAt: FieldValue.serverTimestamp(), proposalPicture: null, proposalPictureUrl: null };
    if (what === "withdraw") {
      // Kept, as declined by its own proposer and already put away: its id
      // stays taken, so no later section can inherit lists that still name it.
      transaction.update(ref, {
        ...putAway,
        status: "declined",
        declineNote: null,
        decidedAt: FieldValue.serverTimestamp(),
        decidedBy: identity.uid,
        unfinished: true,
        withdrawn: true,
      });
    } else if (what === "dismiss") {
      transaction.update(ref, putAway);
    }
    return { what, status: section?.status ?? null };
  });
  const answer = withdrawalAnswer(outcome.what, outcome.status);
  if (answer.code === 404) return noSuchSection(response);
  if (answer.code === 409) {
    response.status(409).json(answer.body);
    return;
  }
  // A declined proposal's lists stop waiting; doing it again is doing nothing.
  if (outcome.what === "withdraw" || outcome.status === "declined") {
    await rewriteWhere(PUBLISHED, "proposedSection", id, WITHDRAWN_LISTS);
    await ref.update({ unfinished: false });
  }
  await discardProposalPicture(id);
  if (outcome.what === "withdraw") claimedSectionsCache.invalidate();
  response.status(200).json(answer.body);
}

/**
 * The queue, oldest first, each with who asked, its picture, its palette and
 * how many lists wait for it; then the decisions whose lists were not all
 * moved, oldest decision first, each with `finish`, the call that completes it.
 */
async function readSectionQueue(response: Response, identity: Identity): Promise<void> {
  if ((await roleFor(response, identity, "queue")) === null) return;
  const sections = getFirestore().collection(SECTIONS);
  const [pending, unfinished] = await Promise.all([
    sections.where("status", "==", "pending").limit(SECTION_QUEUE_READ).get(),
    sections.where("unfinished", "==", true).limit(SECTION_QUEUE_READ).get(),
  ]);
  const waiting = pending.docs
    .map((doc) => sectionRecord(doc.id, doc.data() as StoredSection))
    .sort((left, right) => left.createdAtMs - right.createdAtMs);
  const stuck = unfinished.docs
    .map((doc) => sectionRecord(doc.id, doc.data() as StoredSection))
    .filter((one) => one.status !== "pending" && finishCallOf(one) !== null)
    .sort((left, right) => (left.decidedAtMs ?? 0) - (right.decidedAtMs ?? 0));
  const [counts, clashes, stuckCounts] = await Promise.all([
    Promise.all(waiting.map((one) => waitingCount(one.id))),
    nameClashesOf(waiting),
    Promise.all(stuck.map((one) => waitingCount(one.id))),
  ]);
  const viewer: Viewer = { uid: identity.uid, moderator: true };
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({
    sections: [
      ...waiting.map((one, at) => withClash(sectionView(one, viewer, noStats(one.id), false, counts[at]), clashes[at])),
      ...stuck.map((one, at) => withClash(sectionView(one, viewer, noStats(one.id), false, stuckCounts[at]), null)),
    ],
  });
}

function withClash(view: SectionView, nameClash: NameClash): SectionView {
  return { ...view, nameClash };
}

/**
 * For the staff: what each waiting proposal's name already belongs to, read
 * from the reservations the names are claimed by. Two reads per proposal, its
 * topic name and its section name, then the holders, each step one batch.
 */
async function nameClashesOf(proposals: readonly SectionRecord[]): Promise<NameClash[]> {
  if (proposals.length === 0) return [];
  const db = getFirestore();
  const topicKeys = proposals.map((one) => topicKeyOf(one.name));
  const sectionKeys = proposals.map((one) => nameKey(one.name));
  const askedTopics = [...new Set(topicKeys.filter((key): key is string => key !== null))];
  const askedSections = [...new Set(sectionKeys)];
  const [topicDocs, sectionDocs] = await Promise.all([
    askedTopics.length === 0 ? [] : db.getAll(...askedTopics.map(topicReservationRef)),
    db.getAll(...askedSections.map(reservationRef)),
  ]);
  const topicReservations = new Map<string, TopicReservation>(
    topicDocs
      .filter((doc) => doc.exists)
      .map((doc) => [doc.get("key") as string, { key: doc.get("key") as string, topicId: doc.get("topicId") as string }]),
  );
  const byKey = new Map<string, NameReservation>(
    sectionDocs
      .filter((doc) => doc.exists)
      .map((doc) => [doc.get("key") as string, { key: doc.get("key") as string, sectionId: doc.get("sectionId") as string }]),
  );
  const sectionReservations = sectionKeys.map((key) => byKey.get(key) ?? null);
  const topicIds = [...new Set([...topicReservations.values()].map((one) => one.topicId).filter(isTopicId))];
  const [holders, sections] = await Promise.all([
    topicIds.length === 0 ? [] : db.getAll(...topicIds.map((id) => db.collection(TOPICS).doc(id))),
    readSectionsById(sectionReservations.flatMap((one, at) => (one === null || one.sectionId === proposals[at].id ? [] : [one.sectionId]))),
  ]);
  const topics = new Map(
    holders.filter((doc) => doc.exists).map((doc) => [doc.id, knownTopic(doc.id, doc.data() as StoredTopic)]),
  );
  const topicSections = [...topics.values()].flatMap((one) => (one.section === null || sections.has(one.section) ? [] : [one.section]));
  (await readSectionsById(topicSections)).forEach((one, id) => sections.set(id, one));
  return proposals.map((proposal, at) => {
    const key = topicKeys[at];
    const topicReservation = key === null ? null : topicReservations.get(key) ?? null;
    return nameClashOf(proposal, {
      topicReservation,
      topic: topicReservation === null ? null : topics.get(topicReservation.topicId) ?? null,
      sectionReservation: sectionReservations[at],
      sections,
    });
  });
}

type MeasuredPicture =
  | { ok: true; bytes: Buffer; contentType: string; width: number; height: number }
  | { ok: false; why: PictureRefusal };

type PreparedPicture = (MeasuredPicture & { ok: false }) | (MeasuredPicture & { ok: true; colours: SectionColours });

/** Vision's look at a picture's colours; when Vision cannot be asked, the palette it gave at proposal time. */
async function pictureColours(bytes: Buffer, palette: readonly string[]): Promise<SectionColours> {
  try {
    return coloursFromPicture(await realPictureColours(bytes), NEUTRAL_COLOURS);
  } catch (error) {
    const fallback = coloursFromPalette(palette);
    if (fallback === null) throw error;
    console.warn("Vision unavailable; colours from the proposal's palette", error);
    return fallback;
  }
}

/**
 * A picture measured and its colours worked out, before anything about it is
 * written. A tint somebody chose stands in for Vision's look at the colours.
 */
async function preparePicture(
  bytes: Buffer | null,
  chosenTint: string | undefined,
  palette: readonly string[],
): Promise<PreparedPicture> {
  const measured = measurePicture(bytes);
  if (!measured.ok) return measured;
  return {
    ...measured,
    colours: chosenTint === undefined ? await pictureColours(measured.bytes, palette) : coloursFromChosenTint(chosenTint, false),
  };
}

function measurePicture(bytes: Buffer | null): MeasuredPicture {
  const judged = judgePicture(bytes);
  if (!judged.ok || bytes === null) return { ok: false, why: judged.ok ? "missing" : judged.why };
  return { ok: true, bytes, contentType: CONTENT_TYPES[judged.size.format], width: judged.size.width, height: judged.size.height };
}

function editFields(edits: SectionEdits): Record<string, unknown> {
  const fields: Record<string, unknown> = {};
  if (edits.name !== undefined) fields.name = edits.name;
  if (edits.names !== undefined) fields.names = edits.names;
  if (edits.icon !== undefined) fields.icon = edits.icon;
  if (edits.rank !== undefined) fields.rank = edits.rank;
  if (edits.hidden !== undefined) fields.hidden = edits.hidden;
  if (edits.pictureFocus !== undefined) fields.pictureFocus = edits.pictureFocus;
  return fields;
}

async function staffView(response: Response, identity: Identity, id: string, status: number): Promise<void> {
  const fresh = await readSectionById(id);
  if (fresh === null) return noSuchSection(response);
  response.status(status).json(sectionView(fresh, { uid: identity.uid, moderator: true }, noStats(id), false));
}

/** The owner making an approved section outright, with a picture from their own folder if they like. */
async function createSection(response: Response, identity: Identity, body: unknown): Promise<void> {
  const role = await roleFor(response, identity, "create");
  if (role === null) return;
  const read = readSectionEdits(body, ["name", "names", "icon", "rank", "pictureId", "pictureFocus", "tint"]);
  if (!read.ok) return refuseSection(response, read);
  const { edits } = read;
  const name = edits.name;
  if (name === undefined) return refuseSection(response, { code: "BAD_NAME", detail: "name" });

  const sections = await readAllSections();
  const names = namesAfter({ name, names: {} }, edits);
  const clash = findClash(names, sections, null);
  if (clash !== null) return refuseSection(response, { code: "NAME_TAKEN", id: clash });
  const pictureId = edits.pictureId ?? undefined;
  const picture = pictureId === undefined ? null : await preparePicture(await readOwnPicture(identity.uid, pictureId), edits.tint, []);
  if (picture !== null && !picture.ok) return refuseSection(response, { code: "BAD_PICTURE", why: picture.why });

  const now = Date.now();
  const bucket = bucketName();
  const colours = picture?.ok ? picture.colours : edits.tint !== undefined ? coloursFromChosenTint(edits.tint, false) : NEUTRAL_COLOURS;
  const db = getFirestore();
  const created = await db.runTransaction(async (transaction): Promise<Created> => {
    const taken = await reservedBy(transaction, names, null);
    if (taken !== null) return { code: "NAME_TAKEN", id: taken };
    const id = await freeSectionId(transaction, name, sections.map((one) => one.id));
    const record: SectionRecord = {
      ...newSection(id, name, now),
      ...colours,
      names: edits.names ?? {},
      icon: edits.icon ?? DEFAULT_ICON,
      rank: edits.rank ?? null,
      picture: picture?.ok && pictureId !== undefined
        ? { url: addressOf(bucket, sectionPicturePath(id, pictureId)), width: picture.width, height: picture.height }
        : null,
      ...(picture?.ok && pictureId !== undefined && edits.pictureFocus ? { pictureFocus: edits.pictureFocus } : {}),
      status: "approved",
      approvedAtMs: now,
      decidedAtMs: now,
      decidedBy: identity.uid,
    };
    transaction.create(db.collection(SECTIONS).doc(id), newSectionDocument(record));
    reserveNames(transaction, names, id);
    const created = { name: record.name, names: record.names, icon: record.icon, rank: record.rank, status: record.status };
    auditInTransaction(transaction, auditEntry(identity.uid, role, "section.create", `${SECTIONS}/${id}`, null, created));
    return { code: null, record };
  });
  if (created.code !== null) return refuseSection(response, created);

  const { record } = created;
  if (picture?.ok && pictureId !== undefined) {
    try {
      await publishSectionPicture(sectionPicturePath(record.id, pictureId), picture.bytes, picture.contentType);
    } catch (error) {
      await db.collection(SECTIONS).doc(record.id).delete();
      throw error;
    }
  }
  await bumpSectionsVersion();
  forgetSections();
  response.status(201).json(sectionView(record, { uid: identity.uid, moderator: true }, noStats(record.id), false));
}

type Settled =
  | { kind: "decided"; outcome: Extract<SectionOutcome, { ok: true }> }
  | { kind: "refused"; reason: SectionActionRefusal; status: SectionStatus | null }
  | { kind: "taken"; id: string; status: SectionStatus | null };

/**
 * A word on a section: approved or declined by the owner or a moderator,
 * merged by the owner. The slow part of an approval, Vision and the copy,
 * comes first and writes nothing anybody reads; then one transaction reads
 * the section again and writes the decision, so of two words at once one
 * stands and the other is told it came too late. The lists move after, and
 * the section says it is unfinished until they have: the same word again
 * finishes the job.
 */
async function settleSection(
  response: Response,
  identity: Identity,
  id: string,
  action: SectionAction,
  body: unknown,
): Promise<void> {
  const role = await roleFor(response, identity, action);
  if (role === null) return;
  const found = isSectionId(id) ? await readSectionById(id) : null;
  if (found === null) return noSuchSection(response);
  const source = (body ?? {}) as Record<string, unknown>;
  const intoId = action === "merge" && isSectionId(source.into) ? source.into : null;
  const into = intoId === null ? null : await readSectionById(intoId);
  const early = decideSectionAction(action, found, into);
  if (!early.ok) return refuseSectionAction(response, early.reason);

  const update: Record<string, unknown> = {
    status: early.status,
    decidedAt: FieldValue.serverTimestamp(),
    decidedBy: identity.uid,
    unfinished: true,
  };
  let names: string[] = [];
  let copied = false;
  if (action === "approve" && !early.resume) {
    // A pin is part of the order, and the order is the owner's.
    if (source.rank !== undefined && !mayCall(role, "order")) {
      response.status(403).json({ error: "Not yours", code: "NOT_YOURS", detail: "owner_only" });
      return;
    }
    const read = readSectionEdits(body, ["name", "names", "icon", "rank", "tint"], found.names);
    if (!read.ok) return refuseSection(response, read);
    if (read.edits.name !== undefined || read.edits.names !== undefined) {
      names = namesAfter(found, read.edits);
      const clash = findClash(names, await readAllSections(), id);
      if (clash !== null) return refuseSection(response, { code: "NAME_TAKEN", id: clash });
    }
    const path = found.proposalPicture;
    const chosen = read.edits.tint ?? (found.tintChosen ? found.tint.light : undefined);
    const picture = await preparePicture(path === null ? null : await readStoredPicture(path), chosen, found.palette);
    if (!picture.ok || path === null) return refuseSection(response, { code: "BAD_PICTURE", why: picture.ok ? "missing" : picture.why });
    const published = sectionPicturePath(id, pictureIdOf(path));
    await publishSectionPicture(published, picture.bytes, picture.contentType);
    copied = true;
    Object.assign(update, editFields(read.edits), picture.colours, {
      picture: { url: addressOf(bucketName(), published), width: picture.width, height: picture.height },
      approvedAt: FieldValue.serverTimestamp(),
      fileUnder: null,
      proposalPicture: null,
      proposalPictureUrl: null,
    });
  }
  if (action === "decline") {
    update.declineNote = cleanText(source.note, MAX_DECLINE_NOTE_LENGTH);
  }
  if (early.mergedInto !== null) {
    update.mergedInto = early.mergedInto;
  }

  const db = getFirestore();
  const ref = db.collection(SECTIONS).doc(id);
  const settled = await db.runTransaction(async (transaction): Promise<Settled> => {
    const [fresh, target] = await Promise.all([
      transaction.get(ref),
      intoId === null ? null : transaction.get(db.collection(SECTIONS).doc(intoId)),
    ]);
    if (!fresh.exists) return { kind: "refused", reason: "settled", status: null };
    const section = sectionRecord(id, fresh.data() as StoredSection);
    const targetRecord = target?.exists ? sectionRecord(target.id, target.data() as StoredSection) : null;
    const outcome = decideSectionAction(action, section, targetRecord);
    if (!outcome.ok) return { kind: "refused", reason: outcome.reason, status: section.status };
    if (outcome.resume !== early.resume) return { kind: "refused", reason: "settled", status: section.status };
    if (outcome.resume) return { kind: "decided", outcome };
    const clash = names.length > 0 ? await reservedBy(transaction, names, id) : null;
    if (clash !== null) return { kind: "taken", id: clash, status: section.status };
    transaction.update(ref, update);
    if (names.length > 0) reserveNames(transaction, names, id);
    const change = changedFields(section as unknown as Record<string, unknown>, update);
    auditInTransaction(transaction, auditEntry(identity.uid, role, `section.${action}` as AuditAction, `${SECTIONS}/${id}`, change.before, change.after));
    return { kind: "decided", outcome };
  });
  if (settled.kind !== "decided") {
    // The copy made for an approval that did not happen is nobody's; one another approval won keeps it.
    if (copied && settled.status !== "approved") await discardSectionPictures(id);
    if (settled.kind === "taken") return refuseSection(response, { code: "NAME_TAKEN", id: settled.id });
    return refuseSectionAction(response, settled.reason);
  }

  const { outcome } = settled;
  await rewriteWhere(PUBLISHED, "proposedSection", id, outcome.waiting);
  if (outcome.filed !== null) await rewriteWhere(PUBLISHED, "category", id, outcome.filed);
  if (outcome.mergedInto !== null) await pointAt(id, outcome.mergedInto);
  // A declined proposer still sees their picture until they put the notice away.
  if (action !== "decline") await discardProposalPicture(id);
  await ref.update({ unfinished: false });
  if (action !== "decline") await bumpSectionsVersion();
  forgetSections();
  await staffView(response, identity, id, 200);
}

/**
 * The owner's edit of a section. An approved one may change anything: a new
 * picture brings new colours unless the same call names a tint, which wins,
 * and `pictureId: null` takes the picture away and leaves the colours. A
 * built-in keeps its own colours whatever picture it is given, and its tint
 * is taken as given. A proposal still waiting may have its name,
 * translations, icon, picture and tint changed and stays waiting: its
 * picture is replaced in the private folder, never removed, and its palette
 * looked at again, a tint chosen for it is kept for approval, and its place
 * and visibility wait for approval (400 INVALID).
 */
async function editSection(response: Response, identity: Identity, id: string, body: unknown): Promise<void> {
  const role = await roleFor(response, identity, "edit");
  if (role === null) return;
  const found = isSectionId(id) ? await readSectionById(id) : null;
  if (found === null) return noSuchSection(response);
  if (found.status !== "approved" && found.status !== "pending") {
    response.status(409).json({ error: "Only an approved or waiting section is edited", code: "SETTLED" });
    return;
  }
  const waiting = found.status === "pending";
  const notYet = notYetEditable(found.status, body);
  if (notYet !== null) {
    response.status(400).json({ error: "A waiting section gets its place when it is approved", code: "INVALID", detail: notYet });
    return;
  }
  const read = readSectionEdits(body, waiting ? PENDING_EDIT_FIELDS : APPROVED_EDIT_FIELDS, found.names);
  if (!read.ok) return refuseSection(response, read);
  const { edits } = read;
  const pictureRefusal = pictureEditRefusal(found, role, edits.pictureId);
  if (pictureRefusal === "built_in") {
    response.status(409).json({ error: "Only the owner gives a built-in section a picture", code: "BUILT_IN", detail: "pictureId" });
    return;
  }
  if (pictureRefusal === "waiting") {
    response.status(400).json({ error: "A waiting section keeps its picture", code: "INVALID", detail: "pictureId" });
    return;
  }
  if (edits.hidden === true && found.id === OTHER) {
    response.status(409).json({ error: "Other stays open: lists fall back to it", code: "BUILT_IN", detail: "hidden" });
    return;
  }
  const names = edits.name !== undefined || edits.names !== undefined ? namesAfter(found, edits) : [];
  if (names.length > 0) {
    const clash = findClash(names, await readAllSections(), id);
    if (clash !== null) return refuseSection(response, { code: "NAME_TAKEN", id: clash });
  }

  const update = editFields(edits);
  const pictureId = edits.pictureId;
  // A file this edit writes, removed again if the edit does not land; and the one it makes old, removed if it does.
  let copied: string | null = null;
  let replaced: string | null = null;
  if (typeof pictureId === "string" && waiting) {
    const bytes = await readOwnPicture(identity.uid, pictureId);
    const judged = judgePicture(bytes);
    if (!judged.ok || bytes === null) return refuseSection(response, { code: "BAD_PICTURE", why: judged.ok ? "missing" : judged.why });
    const path = proposalPath(id, pictureId);
    const same = path === found.proposalPicture;
    // The same file written again keeps its address, so a refused edit leaves the stored one working.
    const token = (same ? tokenOf(found.proposalPictureUrl) : null) ?? randomUUID();
    await keepForProposal(path, bytes, CONTENT_TYPES[judged.size.format], token);
    copied = same ? null : path;
    replaced = same ? null : found.proposalPicture;
    Object.assign(update, {
      proposalPicture: path,
      proposalPictureUrl: tokenAddressOf(bucketName(), path, token),
      palette: await paletteFor(bytes),
    });
  } else if (typeof pictureId === "string") {
    const bytes = await readOwnPicture(identity.uid, pictureId);
    const picture = found.builtIn ? measurePicture(bytes) : await preparePicture(bytes, edits.tint, found.palette);
    if (!picture.ok) return refuseSection(response, { code: "BAD_PICTURE", why: picture.why });
    const path = sectionPicturePath(id, pictureId);
    const url = addressOf(bucketName(), path);
    await publishSectionPicture(path, picture.bytes, picture.contentType);
    // The same file again is the picture it already has, never one to clean up.
    copied = found.picture?.url === url ? null : path;
    Object.assign(update, "colours" in picture ? picture.colours : {}, { picture: { url, width: picture.width, height: picture.height } });
  } else if (pictureId === null) {
    update.picture = null;
  }
  // The focus goes with the picture: a new one sent without a focus, or none, shows from the centre.
  if (edits.pictureFocus === undefined && pictureId !== undefined && found.pictureFocus && (copied !== null || pictureId === null)) {
    update.pictureFocus = null;
  }
  // A new picture on any section but a built-in already brought its colours, the chosen tint among them.
  if (edits.tint !== undefined && (waiting || typeof pictureId !== "string" || found.builtIn)) {
    Object.assign(update, coloursFromChosenTint(edits.tint, found.builtIn));
    if (waiting) update.tintChosen = true;
  }

  const db = getFirestore();
  const ref = db.collection(SECTIONS).doc(id);
  type Saved = { replaced: string | null } | "settled" | { taken: string };
  const saved = await keepingOnlyIfWritten(copied, () => db.runTransaction(async (transaction): Promise<Saved> => {
    const fresh = await transaction.get(ref);
    if (!fresh.exists || fresh.get("status") !== found.status) return "settled";
    const current = sectionRecord(id, fresh.data() as StoredSection);
    const clash = names.length > 0 ? await reservedBy(transaction, names, id) : null;
    if (clash !== null) return { taken: clash };
    const stale = names.length > 0 ? await ownReservations(transaction, releasedNames(namesAfter(current, {}), names), id) : [];
    if (Object.keys(update).length > 0) transaction.update(ref, update);
    if (names.length > 0) reserveNames(transaction, names, id);
    stale.forEach((one) => transaction.delete(one));
    const change = changedFields(current as unknown as Record<string, unknown>, update);
    if (change.after !== null) {
      auditInTransaction(transaction, auditEntry(identity.uid, role, "section.edit", `${SECTIONS}/${id}`, change.before, change.after));
    }
    if (waiting || !("picture" in update)) return { replaced: null };
    // The picture this edit replaces, as the section says now rather than when it was first read.
    const before = (fresh.get("picture") as SectionPicture | null | undefined)?.url;
    const after = (update.picture as SectionPicture | null)?.url;
    return { replaced: replacedSectionPicture(id, before, after) };
  }));
  if (typeof saved === "string" || "taken" in saved) {
    if (copied !== null) await discardStoredPicture(copied);
    if (saved === "settled") {
      response.status(409).json({ error: "That section was decided meanwhile", code: "SETTLED" });
      return;
    }
    return refuseSection(response, { code: "NAME_TAKEN", id: saved.taken });
  }
  if (waiting) {
    if (replaced !== null) await discardStoredPicture(replaced);
    claimedSectionsCache.invalidate();
  } else {
    if (saved.replaced !== null) await discardStoredPicture(saved.replaced);
    await bumpSectionsVersion();
    forgetSections();
  }
  await staffView(response, identity, id, 200);
}

/** The download token a stored address carries, if it carries one. */
function tokenOf(address: string | null): string | null {
  if (address === null) return null;
  try {
    return new URL(address).searchParams.get("token");
  } catch {
    return null;
  }
}

/** Inside a transaction: the reservations of these name keys that this section itself holds. Reads only. */
async function ownReservations(
  transaction: FirebaseFirestore.Transaction,
  keys: readonly string[],
  sectionId: string,
): Promise<FirebaseFirestore.DocumentReference[]> {
  if (keys.length === 0) return [];
  const docs = await transaction.getAll(...keys.map(reservationRef));
  return docs.filter((doc) => doc.exists && doc.get("sectionId") === sectionId).map((doc) => doc.ref);
}

/**
 * The owner's order screen saved: ranks and what is hidden, in one
 * transaction with the version it was drawn from, which moves on with it.
 */
async function putSectionOrder(response: Response, identity: Identity, body: unknown): Promise<void> {
  const role = await roleFor(response, identity, "order");
  if (role === null) return;
  const source = (body ?? {}) as { ids?: unknown; hidden?: unknown; version?: unknown };
  if (!Number.isSafeInteger(source.version)) {
    response.status(400).json({ error: "Which version was this order drawn from?", code: "BAD_ORDER", detail: "version" });
    return;
  }
  // Seeded before the transaction, so the built-ins are there to be ordered.
  await readAllSections();
  const db = getFirestore();
  const config = sectionsConfig();
  const outcome = await db.runTransaction(async (transaction) => {
    const [stored, all] = await Promise.all([transaction.get(config), transaction.get(db.collection(SECTIONS))]);
    const version = (stored.get("version") as number | undefined) ?? 0;
    if (source.version !== version) return { kind: "conflict" as const, version };
    const records = all.docs.map((doc) => sectionRecord(doc.id, doc.data() as StoredSection));
    const decision = decideOrder(source, records);
    if (!decision.ok) return { kind: "bad" as const };
    decision.changes.forEach((one) => transaction.update(db.collection(SECTIONS).doc(one.id), one.fields));
    // Only the sections whose place or visibility moved, each with what it was and what it is.
    const was = new Map(records.map((one) => [one.id, one]));
    const before = Object.fromEntries(
      decision.changes.map((one) => [one.id, Object.fromEntries(Object.keys(one.fields).map((key) => [key, was.get(one.id)?.[key as "rank" | "hidden"] ?? null]))]),
    );
    const after = Object.fromEntries(decision.changes.map((one) => [one.id, one.fields]));
    auditInTransaction(transaction, auditEntry(identity.uid, role, "section.order", `${CONFIG}/${SECTIONS_CONFIG}`, before, after));
    transaction.set(config, { version: version + 1, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return { kind: "saved" as const };
  });
  if (outcome.kind === "conflict") {
    response.status(409).json({
      error: "The sections changed since this order was drawn",
      code: "CONFLICT",
      detail: "version",
      version: outcome.version,
    });
    return;
  }
  if (outcome.kind === "bad") {
    response.status(400).json({ error: "Every id once, each an approved section, and Other never hidden", code: "BAD_ORDER" });
    return;
  }
  forgetSections();
  await readSections(response, identity);
}

/**
 * The owner removing a section outright, which is only for one nothing is
 * filed under, waits for, or names as an approved or waiting topic's place. A proposal filed
 * under it is filed under Other instead; its followers stop following it.
 */
async function deleteSection(response: Response, identity: Identity, id: string): Promise<void> {
  const role = await roleFor(response, identity, "delete");
  if (role === null) return;
  const found = isSectionId(id) ? await readSectionById(id) : null;
  if (found === null) return noSuchSection(response);
  const [filed, waiting, topicStatuses] = await Promise.all([
    countWhere(PUBLISHED, "category", id),
    waitingCount(id),
    getFirestore().collection(TOPICS).where("section", "==", id).select("status").get(),
  ]);
  const topics = liveTopics(topicStatuses.docs.map((doc) => doc.get("status")));
  const decision = decideDeletion(found, { lists: filed + waiting, topics });
  if (!decision.ok) {
    if (decision.reason === "built_in") {
      response.status(409).json({ error: "A built-in section stays", code: "BUILT_IN" });
    } else {
      response.status(409).json({
        error: "Lists or topics are still in that section",
        code: "NOT_EMPTY",
        detail: topics > 0 && filed + waiting === 0 ? "topics" : "lists",
        lists: filed + waiting,
        topics,
      });
    }
    return;
  }
  await rewriteWhere(SECTIONS, "fileUnder", id, { fileUnder: OTHER });
  await deleteWhere(SECTION_FOLLOWS, "section", id);
  const batch = getFirestore().batch();
  batch.delete(getFirestore().collection(SECTIONS).doc(id));
  auditInBatch(batch, auditEntry(identity.uid, role, "section.delete", `${SECTIONS}/${id}`, { name: found.name, status: found.status }, null));
  await batch.commit();
  await discardSectionPictures(id);
  await discardProposalPicture(id);
  await bumpSectionsVersion();
  forgetSections();
  response.status(204).send();
}

/** Everything else that named a merged section names where it went: topics, follows, older merges and proposals filed under it. */
async function pointAt(from: string, into: string): Promise<void> {
  await rewriteWhere(TOPICS, "section", from, { section: into });
  await rewriteWhere(SECTIONS, "mergedInto", from, { mergedInto: into });
  await rewriteWhere(SECTIONS, "fileUnder", from, { fileUnder: into });
  const follows = getFirestore().collection(SECTION_FOLLOWS);
  // Two writes a follow: the new one set, so somebody already following both ends up with one.
  await inPages(SECTION_FOLLOWS, "section", from, ["follower", "createdAt"], WRITES_PER_BATCH / 2, (batch, doc) => {
    const follower = doc.get("follower") as string;
    batch.set(follows.doc(sectionFollowId(follower, into)), {
      follower,
      section: into,
      createdAt: doc.get("createdAt") ?? FieldValue.serverTimestamp(),
    });
    batch.delete(doc.ref);
  });
}

/**
 * Every document of a collection with `field == value`, a page at a time,
 * reading only `fields` of each, each page one batch. A merge of a big
 * section never holds its lists in memory, and one cut short is finished by
 * asking again: whatever was moved no longer matches.
 */
async function inPages(
  collection: string,
  field: string,
  value: string,
  fields: readonly string[],
  pageSize: number,
  write: (batch: FirebaseFirestore.WriteBatch, doc: FirebaseFirestore.QueryDocumentSnapshot) => boolean | void,
): Promise<void> {
  const db = getFirestore();
  let after: string | null = null;
  for (;;) {
    let page = db
      .collection(collection)
      .where(field, "==", value)
      .orderBy(FieldPath.documentId())
      .select(...fields)
      .limit(pageSize);
    if (after !== null) page = page.startAfter(after);
    const read = await page.get();
    if (read.empty) return;
    const batch = db.batch();
    // A row the writer passes over, by answering false, costs no write.
    const writes = read.docs.filter((doc) => write(batch, doc) !== false).length;
    if (writes > 0) await batch.commit();
    if (read.size < pageSize) return;
    after = read.docs[read.size - 1].id;
  }
}

async function rewriteWhere(
  collection: string,
  field: string,
  value: string,
  change: Record<string, unknown>,
): Promise<void> {
  // A list's section or topic is what it shows too: an editor's older copy must not put it back.
  const write = collection === PUBLISHED ? { ...change, ...nextRevision(), ...contentWritten() } : change;
  await inPages(collection, field, value, [], WRITES_PER_BATCH, (batch, doc) => {
    batch.update(doc.ref, write);
  });
}

async function deleteWhere(collection: string, field: string, value: string): Promise<void> {
  await inPages(collection, field, value, [], WRITES_PER_BATCH, (batch, doc) => {
    batch.delete(doc.ref);
  });
}

/**
 * The count is read here rather than kept on the author, because there is no
 * author document: an author is whoever published something.
 */
async function readFollowState(response: Response, identity: Identity, authorUid: string): Promise<void> {
  if (!isUid(authorUid)) {
    response.status(400).json({ error: "Which author?", code: "INVALID" });
    return;
  }
  const collection = getFirestore().collection(FOLLOWS);
  const [mine, followers] = await Promise.all([
    collection.doc(followId(identity.uid, authorUid)).get(),
    collection.where("author", "==", authorUid).count().get(),
  ]);

  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({ following: mine.exists, followers: followers.data().count });
}

/**
 * Authors worth following, taken from the lists people have taken most --
 * the only standing anybody has here. Read wide and thinned to one entry per
 * author; whoever is already followed is left out, and so is the reader.
 */
async function readSuggestedAuthors(response: Response, identity: Identity): Promise<void> {
  const [popular, already] = await Promise.all([
    getFirestore()
      .collection(PUBLISHED)
      .orderBy("takeCount", "desc")
      .limit(SUGGESTIONS_READ)
      .get(),
    followedBy(identity.uid),
  ]);

  const skip = new Set([...already, identity.uid]);
  const authors = new Map<string, { uid: string; name: string; photoUrl: string | null; takeCount: number }>();
  for (const doc of popular.docs) {
    const data = doc.data() as StoredList;
    if (!inFeeds(data) || isAnonymous(data) || skip.has(data.authorUid) || authors.has(data.authorUid)) {
      continue;
    }
    authors.set(data.authorUid, {
      uid: data.authorUid,
      name: data.authorName,
      photoUrl: data.authorPhotoUrl ?? null,
      takeCount: data.takeCount ?? 0,
    });
    if (authors.size === SUGGESTIONS) {
      break;
    }
  }

  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({ authors: [...authors.values()] });
}

async function follow(response: Response, identity: Identity, authorUid: string): Promise<void> {
  const collection = getFirestore().collection(FOLLOWS);
  // Counted before deciding rather than after, so the ceiling is the real one
  // and not one this request has already stepped over.
  const already = await collection.where("follower", "==", identity.uid).count().get();
  const decision = decideFollow(
    { uid: identity.uid, isAnonymous: identity.isAnonymous, following: already.data().count },
    authorUid,
  );
  if (!decision.ok) {
    return void refuseFollow(response, decision.reason);
  }

  // A deterministic id, so following twice writes the same document rather
  // than leaving two rows that say the same thing.
  await collection.doc(followId(identity.uid, authorUid)).set({
    follower: identity.uid,
    author: authorUid,
    createdAt: FieldValue.serverTimestamp(),
  });
  response.status(200).json({ following: true });
}

async function unfollow(response: Response, identity: Identity, authorUid: string): Promise<void> {
  if (!isUid(authorUid)) {
    response.status(400).json({ error: "Which author?", code: "INVALID" });
    return;
  }
  // Deleting what is not there is what the caller asked for either way.
  await getFirestore().collection(FOLLOWS).doc(followId(identity.uid, authorUid)).delete();
  response.status(200).json({ following: false });
}

function refuseFollow(response: Response, reason: string): void {
  switch (reason) {
    case "not_signed_in":
      response.status(403).json({ error: "Sign in to follow", code: "NOT_SIGNED_IN" });
      return;
    case "yourself":
      response.status(409).json({ error: "You already have your own lists", code: "YOURSELF" });
      return;
    case "too_many":
      response.status(409).json({ error: "Following too many people", code: "TOO_MANY_FOLLOWING" });
      return;
    default:
      response.status(400).json({ error: "Which author?", code: "INVALID" });
  }
}

/**
 * The only thing the popular ordering counts. Once per account and written
 * down as a document, or one phone tapping all afternoon would decide what
 * everybody sees. Taking your own list back does not count, and neither does
 * anybody whose report would not weigh: a guest costs one request.
 */
async function recordTake(response: Response, identity: Identity, listId: string): Promise<void> {
  const db = getFirestore();
  const list = db.collection(PUBLISHED).doc(listId);
  const take = db.collection(TAKES).doc(`${listId}_${identity.uid}`);
  const weighs = await weighsNow(identity);
  let authorOfTake: string | undefined;
  const counted = await db.runTransaction(async (transaction) => {
    const [snapshot, taken] = await transaction.getAll(list, take);
    if (!snapshot.exists) return null;
    authorOfTake = snapshot.get("authorUid");
    if (!countsAsTake({ takerUid: identity.uid, authorUid: snapshot.get("authorUid"), weighs, alreadyTaken: taken.exists })) {
      return false;
    }
    transaction.set(take, { listId, taker: identity.uid, createdAt: FieldValue.serverTimestamp() });
    transaction.update(list, { takeCount: FieldValue.increment(1) });
    return true;
  });
  if (counted === null) {
    response.status(404).json({ error: "No such list", code: "NOT_FOUND" });
    return;
  }
  // Its figures count people, guests too, once per list (src/listStats.ts); `counted` stays the public count's.
  await countSafely(async () => {
    if (await countsForList(identity, authorOfTake)) await countTook(listId, identity.uid, dayOf(Date.now()));
  });
  response.status(200).json({ counted });
}

/** Whether this caller's word counts: towards hiding a list, and towards its takes. */
async function weighsNow(identity: Identity): Promise<boolean> {
  if (identity.isAnonymous) return false;
  const [ban, account] = await Promise.all([readBan(identity), getAuth().getUser(identity.uid)]);
  const accountAgeMs = Date.now() - (Date.parse(account.metadata.creationTime) || Date.now());
  return weighsOnHiding({ isAnonymous: false, banned: isBanned(ban, Date.now()), accountAgeMs });
}

/**
 * Straight from the collection rather than from the phone: a list published
 * from a device they no longer have is still theirs, and this is the only
 * place it can be seen or taken down.
 */
async function readMine(response: Response, identity: Identity): Promise<void> {
  const snapshot = await getFirestore()
    .collection(PUBLISHED)
    .where("authorUid", "==", identity.uid)
    .orderBy("updatedAt", "desc")
    .get();

  const proposals = await proposalsWaitedFor(snapshot.docs);
  // Its author sees an Update waiting for staff as the list (src/updateReview.ts).
  const waiting = await pendingUpdatesOf(snapshot.docs.filter((doc) => doc.get("pendingUpdate")).map((doc) => doc.id));
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({
    lists: snapshot.docs.map((doc) => {
      const approved = doc.data() as StoredList;
      const data = asAuthorSees(approved, waiting.get(doc.id) ?? null);
      return {
        ...toSummary(doc.id, data, identity, identity.isAnonymous ? null : new Set()),
        ...authorMarks(approved),
        ...ownAuthor(data),
        ...waitingFor(data.proposedSection, proposals),
        ...(typeof data.boardUid === "string" ? { boardUid: data.boardUid } : {}),
        underReview: data.underReview === true,
        ...(awaitsApproval(data) ? { awaitingApproval: true } : {}),
      };
    }),
  });
}

/** The Updates waiting for staff of these lists, read in one batch, by list. */
async function pendingUpdatesOf(listIds: readonly string[]): Promise<Map<string, PendingUpdate>> {
  if (listIds.length === 0) return new Map();
  const db = getFirestore();
  const docs = await db.getAll(...listIds.map((id) => db.collection(PENDING_UPDATES).doc(id)));
  const found = new Map<string, PendingUpdate>();
  for (const doc of docs) {
    const pending = doc.exists ? readPendingUpdate(doc.data()) : null;
    if (pending !== null) found.set(doc.id, pending);
  }
  return found;
}

/**
 * The proposals these lists wait for, read in one batch: a list waiting for
 * a proposed section says which, so a reader can say where it will move.
 */
async function proposalsWaitedFor(docs: readonly FirebaseFirestore.DocumentSnapshot[]): Promise<Map<string, SectionRecord>> {
  return await readSectionsById(
    docs.map((doc) => (doc.data() as StoredList).proposedSection).filter((id): id is string => typeof id === "string"),
  );
}

/**
 * The queue, newest first. Reports are per reporter, so several people
 * complaining about one list arrive as several rows; grouping them here
 * would hide how many there were, which is the useful part.
 */
async function readReports(response: Response, identity: Identity): Promise<void> {
  const role = await roleOf(identity);
  if (role === null) {
    response.status(403).json({ error: "Not yours", code: "NOT_YOURS" });
    return;
  }

  const db = getFirestore();
  const snapshot = await db
    .collection(REPORTS)
    .orderBy("createdAt", "desc")
    .limit(REPORT_PAGE_SIZE)
    .get();

  const filed: QueuedReport[] = snapshot.docs.map((doc) => {
    const data = doc.data();
    return {
      listId: data.listId,
      listTitle: data.listTitle,
      // A list gone since leaves only the report to go by, and one filed before
      // reports said whether the list was anonymous names nobody but to the owner.
      authorName: data.anonymous === false || role === "owner" ? data.authorName : "",
      reason: data.reason,
      note: data.note ?? null,
      createdAtMs: data.createdAt?.toMillis?.() ?? 0,
    };
  });

  // Whether each one is out of the feed, and whether it has already been kept
  // once. Read here rather than copied onto every report, because a report is
  // a thing somebody said and does not change when the list's standing does.
  const listIds = [...new Set(filed.map((one) => one.listId))];
  const lists = listIds.length > 0 ? await db.getAll(
    ...listIds.map((id) => db.collection(PUBLISHED).doc(id)),
  ) : [];
  // An anonymous list's author is the owner's to know, as in admin/lists, and
  // read from the list itself: reports filed before this kept the name.
  const named = new Map<string, string>();
  // A removed list leaves only its reports, and one that does not say it was named may not have been.
  const unnamed = new Set(snapshot.docs.filter((doc) => doc.get("anonymous") !== false).map((doc) => doc.get("listId") as string));
  const state = new Map(
    lists.map((doc) => {
      const data = (doc.data() ?? {}) as StoredList;
      const shown = !doc.exists || !isAnonymous(data) || role === "owner";
      if (doc.exists) named.set(doc.id, shown ? data.authorName : "");
      return [doc.id, {
        hidden: data.underReview === true,
        reviewed: data.reviewed === true,
        // The list's own cover if it has one, and the first card's picture
        // otherwise -- the feed shows the same thing, so this is what the
        // person complaining was looking at.
        coverImageUrl: collageImage({ coverImageUrl: data.coverImageUrl ?? null, previewImages: data.previewImages ?? [] }),
        authorUid: shown ? data.authorUid ?? null : null,
        authorPhotoUrl: shown ? data.authorPhotoUrl ?? null : null,
        anonymous: doc.exists ? isAnonymous(data) : unnamed.has(doc.id),
        noteCards: data.cardNotes?.cards.length ?? 0,
      }];
    }),
  );
  for (const one of filed) one.authorName = named.get(one.listId) ?? one.authorName;

  response.setHeader("Cache-Control", "no-store");
  // Reports about a ranking, an author or a face beside them (since 03.12.2026); older clients read `reports` only.
  response.status(200).json({ reports: groupReports(filed, state), subjects: await readSubjectQueue() });
}

/**
 * Ends a complaint one way or the other. Taking the list down removes it
 * for everyone; dismissing leaves it and only clears the queue. Both drop
 * the reports, because a complaint that has been answered is not pending.
 */
async function settleReports(
  response: Response,
  identity: Identity,
  listId: string,
  takeDown: boolean,
  banLength: BanLength | null,
): Promise<void> {
  const role = await roleOf(identity);
  if (role === null) {
    response.status(403).json({ error: "Not yours", code: "NOT_YOURS" });
    return;
  }

  const db = getFirestore();
  const [filed, listDoc] = await Promise.all([
    db.collection(REPORTS).where("listId", "==", listId).get(),
    db.collection(PUBLISHED).doc(listId).get(),
  ]);
  // The topic's count of lists comes down with the list; read before the batch removes it.
  const topicId = listDoc.exists ? (listDoc.data() as StoredList).topicId ?? null : null;
  const listed = listDoc.exists ? (listDoc.data() as StoredList) : null;
  // Read before the batch deletes the list and the complaints.
  const authorUid = banTarget(listed?.authorUid, filed.docs.map((doc) => doc.data().authorUid));
  if (await refusedAsStaffTarget(response, role, authorUid)) return;
  // What they were reported for, kept on the ban so the moderator's own
  // memory of why is not the only record of it.
  const reasonForBan = filed.docs.map((doc) => doc.data().reason as string).find(Boolean) ?? null;
  const batch = db.batch();
  filed.docs.forEach((doc) => batch.delete(doc.ref));
  // A decision on the withdrawn list, or taking down a list held because of it, ends the hold; leaving a held one up does not.
  const holds = listed === null
    ? (await db.collection(PUBLISH_HOLDS).where("listId", "==", listId).get()).docs.map((doc) => doc.ref)
    : takeDown && filed.docs.some((doc) => doc.get("reporterUid") === HELD) ? [db.collection(PUBLISH_HOLDS).doc(listed.authorUid)] : [];
  holds.forEach((ref) => batch.delete(ref));
  const standing = { underReview: listed?.underReview === true, reviewed: listed?.reviewed === true };
  let banned: { uid: string; ban: Ban } | null = null;
  if (takeDown) {
    auditInBatch(batch, auditEntry(identity.uid, role, "report.takedown", `${PUBLISHED}/${listId}`,
      { ...standing, reports: filed.size }, { removed: true }));
    batch.delete(db.collection(PUBLISHED).doc(listId));
    // An Update of it waiting for staff goes with it; its copies are in the list's folder.
    batch.delete(db.collection(PENDING_UPDATES).doc(listId));
    // So do the texts its author showed; one written since is taken below.
    (await listNotesRefs(listId)).forEach((ref) => batch.delete(ref));
    if (topicId !== null) {
      batch.update(db.collection(TOPICS).doc(topicId), { listCount: FieldValue.increment(-1) });
    }
    // Only with a takedown. Putting a list back and banning its author in one
    // gesture would be two opposite judgements at once.
    if (banLength !== null && authorUid !== null) {
      const ban = banFrom(banLength, Date.now(), reasonForBan);
      batch.set(db.collection(BANS).doc(authorUid), ban);
      auditInBatch(batch, auditEntry(identity.uid, role, "ban.set", `${BANS}/${authorUid}`, null, { ...ban, length: banLength }));
      banned = { uid: authorUid, ban };
    }
  } else {
    const change = changedFields(standing, { underReview: false, reviewed: true });
    auditInBatch(batch, auditEntry(identity.uid, role, "report.dismiss", `${PUBLISHED}/${listId}`,
      { ...change.before, reports: filed.size }, change.after));
    // Back into the feed, and marked so that the next three complaints cannot
    // take it out again. Somebody looked; that is what looking is for.
    // A list its author removed meanwhile stays removed rather than coming back as a husk.
    if (listDoc.exists) batch.update(listDoc.ref, { underReview: false, reviewed: true });
  }
  await batch.commit();
  if (banned !== null) await replaceKeptBans(banned.uid, banned.ban);
  if (takeDown) {
    await removeListNotes(listId);
    await takeDownPictures(listId, realTakedownPictureTools(discardCopiesOf));
    // The site shows no link to a list taken down, and never will: the cards people added for theirs go.
    await removeSharedCardsWhere("listId", listId, "takedown");
  }

  response.status(204).send();
}

/** What counting an opening needs of the request (src/listStats.ts). */
interface Reading {
  from: "fromNew" | "fromFeatured" | null;
  address: string;
  userAgent: string;
  service: boolean;
}

function readingOf(request: Request): Reading {
  const userAgent = request.header("User-Agent") ?? "";
  return { from: openFrom(request.query.from), address: request.ip ?? "", userAgent, service: serviceRead(userAgent, request.header("X-TYL-Service")) };
}

const teamSeen = new Map<string, { team: boolean; atMs: number }>();

/** Whether the caller is the owner or a moderator, for counting only: kept five minutes. */
async function teamForCounting(identity: Identity, nowMs: number = Date.now()): Promise<boolean> {
  if (identity.isAnonymous) return false;
  const known = teamSeen.get(identity.uid);
  if (known && nowMs - known.atMs < 5 * 60_000) return known.team;
  const team = (await roleOf(identity)) !== null;
  if (teamSeen.size > 5000) teamSeen.clear();
  teamSeen.set(identity.uid, { team, atMs: nowMs });
  return team;
}

/** Whether what this caller does to a list counts in its figures: not its author's, the house's or the team's. */
async function countsForList(identity: Identity, authorUid: string | undefined): Promise<boolean> {
  if (identity.uid === authorUid || identity.uid === EDITORIAL_UID) return false;
  return !(await teamForCounting(identity));
}

/** Counting never fails what was counted: a take or a ranking is saved before. */
async function countSafely(count: () => Promise<void>): Promise<void> {
  try {
    await count();
  } catch (error) {
    console.warn("List figures not counted", error);
  }
}

/** Counts a person opening a list, once a day (src/listStats.ts). Never throws. */
async function countOpening(identity: Identity, listId: string, data: StoredList, reading: Reading): Promise<void> {
  try {
    if (reading.service || !(await countsForList(identity, data.authorUid))) return;
    const day = dayOf(Date.now());
    const opener = openerOf(identity.uid, identity.uid === GUEST_READER_UID, day, reading.address, reading.userAgent);
    await countOpen({ listId, day, opener, from: reading.from });
  } catch (error) {
    console.warn("List opening not counted", error);
  }
}

async function readOne(response: Response, identity: Identity, id: string, reading: Reading | null = null): Promise<void> {
  const doc = await getFirestore().collection(PUBLISHED).doc(id).get();
  if (!doc.exists) {
    response.status(404).json({ error: "No such list", code: "NOT_FOUND" });
    return;
  }
  const approved = doc.data() as StoredList;
  // Hidden from the feed but open to anyone holding the address would hide it
  // from nobody. The moderator is the exception: the queue sends them here.
  // So is its author, who would otherwise lose their own list on a new device.
  const own = !identity.isAnonymous && identity.uid === approved.authorUid;
  // Its author reads an Update waiting for staff as the list; everybody else the approved one (src/updateReview.ts).
  const data = own && approved.pendingUpdate ? asAuthorSees(approved, (await pendingUpdatesOf([id])).get(id) ?? null) : approved;
  if (data.underReview === true && !own && !(await isModeratorNow(identity))) {
    response.status(404).json({ error: "No such list", code: "NOT_FOUND" });
    return;
  }
  // One document says whether the reader follows this author; a set of one is all the summary needs.
  // The opening is counted meanwhile (17.12.2026).
  const [follows] = await Promise.all([
    identity.isAnonymous ? Promise.resolve(null) : getFirestore().collection(FOLLOWS).doc(followId(identity.uid, data.authorUid)).get().then((doc) => doc.exists),
    reading === null ? Promise.resolve() : countOpening(identity, doc.id, approved, reading),
  ]);
  const followed = follows === null ? null : new Set(follows ? [data.authorUid] : []);
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({ ...detailOf(doc.id, data, identity, followed), ...(own ? authorMarks(approved) : {}) });
}

/** What is wrong with the cards' texts as sent, told in `detail` too. */
function refuseNotes(response: Response, { reason, detail }: { reason: "invalid" | "too_large"; detail: string }): void {
  if (reason === "too_large") return refuse(response, { ok: false, reason, detail });
  response.status(400).json({ error: detail, code: "INVALID", detail });
}

/** Texts as people get them: the card's place and the words, without what names it on its author's board. */
const textsFor = (texts: readonly ShownText[]) => texts.map(({ at, text }) => ({ at, text }));

/**
 * `/lists/{id}/notes` (src/listNotes.ts, 02.01.2027): the texts a list shows on its cards, to whoever may read the
 * list, and its author's choice of showing them, which takes effect at once and leaves the list itself alone.
 */
async function routeListNotes(method: string, id: string, body: unknown, response: Response, identity: Identity): Promise<void> {
  if (method === "GET") return await readNotesOf(response, identity, id);
  if (method === "PUT") return await chooseNotes(response, identity, id, body);
  response.status(405).json({ error: "Use GET or PUT" });
}

async function readNotesOf(response: Response, identity: Identity, id: string): Promise<void> {
  // The list and its texts as of one moment: a text closed or a list hidden a moment ago is in neither.
  const found = await getFirestore().runTransaction(async (transaction) => {
    const doc = await transaction.get(getFirestore().collection(PUBLISHED).doc(id));
    if (!doc.exists) return null;
    const list = doc.data() as StoredList;
    return { list, notes: list.cardNotes ? await readListNotes(transaction, id) : NO_LIST_NOTES };
  }, { readOnly: true });
  const own = found !== null && !identity.isAnonymous && identity.uid === found.list.authorUid;
  if (found === null || (found.list.underReview === true && !own && !(await isModeratorNow(identity)))) {
    response.status(404).json({ error: "No such list", code: "NOT_FOUND" });
    return;
  }
  const { version, show, hidden, shown, waiting } = found.notes;
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json(own ? { version, show, hidden, notes: shown, waiting } : { version, notes: textsFor(shown) });
}

async function chooseNotes(response: Response, identity: Identity, id: string, body: unknown): Promise<void> {
  if (identity.isAnonymous) {
    response.status(403).json({ error: "Sign in first", code: "NOT_SIGNED_IN" });
    return;
  }
  const choice = readChoice(body);
  if (!choice.ok) return refuseNotes(response, choice);
  const db = getFirestore();
  const listRef = db.collection(PUBLISHED).doc(id);
  const pendingRef = db.collection(PENDING_UPDATES).doc(id);
  const done = await db.runTransaction(async (transaction) => {
    const [listDoc, pendingDoc] = await transaction.getAll(listRef, pendingRef);
    if (!listDoc!.exists) return "gone" as const;
    if (listDoc!.get("authorUid") !== identity.uid) return "not_yours" as const;
    const before = await readListNotes(transaction, id);
    const next = chosen(before, choice.value);
    if (next === "full") return "full" as const;
    if (next === "changed") return { changed: true, notes: before };
    const notes = nextListNotes(before, { ...before, ...next });
    if (notes.version === before.version) return { changed: false, notes };
    writeListNotes(transaction, id, identity.uid, before, notes);
    transaction.update(listRef, { cardNotes: notesOnList(notes) });
    if (pendingDoc!.exists && notes.waiting !== null) transaction.update(pendingRef, { noteCards: placesOf(notes.waiting) });
    return { changed: false, notes };
  });
  if (done === "gone") return void response.status(404).json({ error: "No such list", code: "NOT_FOUND" });
  if (done === "not_yours") return void response.status(403).json({ error: "Not yours", code: "NOT_YOURS" });
  if (done === "full") return void response.status(413).json({ error: "Too many hidden cards", code: "TOO_LARGE" });
  const { version, show, hidden } = done.notes;
  response.setHeader("Cache-Control", "no-store");
  if (done.changed) return void response.status(409).json({ error: "Another device changed what is shown. Look at it again.", code: "NOTES_CHANGED", version, show, hidden });
  response.status(200).json({ version, show, hidden });
}

/** A list read whole: its card, its tiers and cards, its revision. */
function detailOf(id: string, data: StoredList, reader: ListReader | null, followed: ReadonlySet<string> | null) {
  return {
    ...toSummary(id, data, reader, followed),
    tiers: data.tiers,
    items: data.items,
    ...(data.cardNotes && data.cardNotes.cards.length > 0 ? { notes: { version: data.cardNotes.version, cards: data.cardNotes.cards } } : {}),
    translations: data.translations ?? {},
    ...(data.language ? { language: data.language } : {}),
    picturesFrom: Array.isArray(data.picturesFrom) ? data.picturesFrom : [],
    underReview: data.underReview === true,
    ...(awaitsApproval(data) ? { awaitingApproval: true } : {}),
    revision: revisionOf(data),
    ...(data.coverAttribution ? { coverAttribution: data.coverAttribution } : {}),
  };
}

/**
 * The cover's credit as written: the editor's new one, the one it had while
 * the cover is the same picture, or none (deleted when there was one).
 */
export function coverCreditFields(
  manual: ManualAttribution | CatalogueCredit | "cleared" | undefined,
  coverImageUrl: string | null,
  previous: Pick<StoredList, "coverImageUrl" | "coverAttribution"> | null,
): { coverAttribution?: ManualAttribution | CatalogueCredit | FieldValue } {
  const kept = coverImageUrl === null || manual === "cleared"
    ? null
    : manual ?? (previous?.coverAttribution && previous.coverImageUrl === coverImageUrl ? previous.coverAttribution : null);
  if (kept !== null) return { coverAttribution: kept };
  return previous?.coverAttribution ? { coverAttribution: FieldValue.delete() } : {};
}

/** A house list's source as written: the one sent, none for null, the one it had when none was sent. */
export function listSourceFields(
  sent: ListSource | null | undefined,
  previous: Pick<StoredList, "listSource"> | null,
): { listSource?: ListSource | FieldValue } {
  const kept = sent === undefined ? previous?.listSource ?? null : sent;
  if (kept !== null) return { listSource: kept };
  return previous?.listSource ? { listSource: FieldValue.delete() } : {};
}

/**
 * The focus a publication keeps for its cover: the one sent (null for the
 * centre), and for a client that sends none the one before while the cover
 * stays the same; none without a cover.
 */
export function coverFocusAfter(
  sent: CoverFocus | null | undefined,
  coverImageUrl: string | null,
  previous: Pick<StoredList, "coverImageUrl" | "coverFocus"> | null,
): CoverFocus | null {
  if (coverImageUrl === null) return null;
  if (sent !== undefined) return sent;
  return previous?.coverFocus && previous.coverImageUrl === coverImageUrl ? previous.coverFocus : null;
}

async function publish(
  response: Response,
  identity: Identity,
  body: unknown,
  existingId: string | null,
  byline: Byline = bylineOf(identity),
  linkLanguages: string[] = linkLanguagesOf(undefined),
): Promise<void> {
  const db = getFirestore();
  const collection = db.collection(PUBLISHED);
  const clock = phaseClock();

  // A board published once is answered with its list, ahead of the count, so
  // an author at the limit gets theirs back. Unpublished, it is gone, and this publishes it anew.
  const boardUid = readBoardUid((body as Record<string, unknown> | null)?.boardUid);
  const fromBoard = existingId === null && boardUid !== null
    ? collection.where("authorUid", "==", byline.uid).where("boardUid", "==", boardUid).limit(1)
    : null;
  // The first reads go together (19.11.2026: one after another they added up);
  // what they say is still answered in this order.
  const pendingRef = existingId ? db.collection(PENDING_UPDATES).doc(existingId) : null;
  const [ban, earlierFromBoard, hold, existing, pendingRead] = await Promise.all([
    readBan(identity),
    fromBoard === null ? Promise.resolve(null) : fromBoard.get(),
    // A list already up is held as well: pouring the withdrawn one into it would otherwise do.
    db.collection(PUBLISH_HOLDS).doc(byline.uid).get(),
    existingId ? collection.doc(existingId).get() : Promise.resolve(null),
    // An Update of it waiting for staff (src/updateReview.ts, 29.11.2026).
    pendingRef === null ? Promise.resolve(null) : pendingRef.get(),
  ]);
  // Before anything is written or answered: somebody who may not publish may not
  // replace what they published either, or a ban would last exactly as long
  // as it took them to edit an old list.
  if (isBanned(ban, Date.now())) {
    response.status(403).json({ error: "You cannot publish at the moment", ...noticeFor(ban) });
    return;
  }
  if (earlierFromBoard !== null && !earlierFromBoard.empty) return answerRepeat(response, earlierFromBoard.docs[0]);
  const held = hold.exists && ((hold.get("untilMs") as number | undefined) ?? 0) > Date.now();

  // Whose list this is, settled before the body is judged (a replaced list's
  // tiers set its limit): replacing somebody else's list should cost nothing.
  let previous: StoredList | null = null;
  if (existing !== null) {
    if (!existing.exists) {
      response.status(404).json({ error: "No such list", code: "NOT_FOUND" });
      return;
    }
    previous = existing.data() as StoredList;
    if (previous.authorUid !== byline.uid) {
      response.status(403).json({ error: "Not yours", code: "NOT_YOURS" });
      return;
    }
  }
  // The list as everybody sees it, and as its author does: an Update of it waiting for staff over it.
  const approved = previous;
  const pendingBefore = pendingRead?.exists ? readPendingUpdate(pendingRead.data()) : null;
  const refusedBefore = readRefusedMark(approved?.updateRefused);
  if (previous !== null) previous = asAuthorSees(previous, pendingBefore);
  // The revision the client's copy was read at: a list written since (by the
  // house, staff or a script) is not written over with the older copy.
  const baseRevision = readBaseRevision(body);
  if (baseRevision === "invalid") {
    response.status(400).json({ error: "Which revision was this list read at?", code: "INVALID", detail: "baseRevision" });
    return;
  }
  // One per press of Update (14.12.2026): the same press sent again after a lost answer is answered as before.
  const updateKey = readUpdateKey(body);
  if (updateKey === "invalid") {
    response.status(400).json({ error: "updateKey is 8 to 100 letters, digits, - or _", code: "INVALID", detail: "updateKey" });
    return;
  }
  // What was sent, so the same Update sent again after a lost answer is known (26.11.2026).
  const sentKey = createHash("sha256").update(JSON.stringify(body ?? null)).digest("hex");
  const again = existingId === null ? null : updatedBefore(previous, updateKey, sentKey);
  if (again !== null && existingId !== null && previous !== null) return updatedAlready(response, existingId, previous, pendingBefore !== null, again, approved?.cardNotes ? await listNotesNow(existingId) : NO_LIST_NOTES);

  const decision = decidePublish({
    body,
    isAnonymous: identity.isAnonymous,
    // Rankings do not consume a list slot; the list-only fast refusal follows classification.
    listsAlreadyPublished: 0,
    uploaderUid: identity.uid,
    storedTierCount: previous?.tiers?.length,
  });
  if (!decision.ok) {
    refuse(response, decision);
    return;
  }
  // The cards' own texts its author names to be shown (src/listNotes.ts); a house list has none.
  const sentNotes = readSentNotes(byline.speaker === null ? (body as Record<string, unknown>).notes : null, decision.draft.items.length);
  if (!sentNotes.ok) return refuseNotes(response, sentNotes);
  // Before a ranking is told apart: a ranking goes out with its author's name too.
  if (byline.speaker === null && refusesAnonymity(decision.draft.anonymous, previous)) {
    response.status(400).json({ error: "Lists are published with their author's name now", code: "ANONYMOUS_GONE" });
    return;
  }

  // Where the board came from, settled before the pictures: the same cards
  // make this a ranking of that list, which copies nothing and names no topic.
  // A list of the author's own being replaced is a republish whatever it says,
  // and the house only ever publishes lists of its own.
  const source = body as Record<string, unknown>;
  const resolved = existingId || byline.speaker !== null
    ? { publication: { kind: "list", basedOn: null } as Publication }
    : await resolvePublication(identity, source, decision.draft);
  if ("code" in resolved) return publicationRefused(response, resolved);
  const { publication } = resolved;
  if (publication.kind === "ranking") {
    return await rank(response, identity, publication.listId, decision.draft, resolved.version!, resolved.boardUid);
  }
  // Default OFF preserves the 50-current-list rule without reading or writing quota events.
  // A configured rolling quota replaces that rule; fifty older lists do not block a new week.
  const newPersonalList = existingId === null && byline.speaker === null;
  // A new list of an ordinary account waits for the owner or a moderator before any feed (26.11.2026).
  const waits = newPersonalList && waitsOnPublish(await feedApprovalOn(), true, (await roleOf(identity)) !== null);
  // With nobody approving, the words of an adult topic keep a new list off the home page; staff may show it (17.12.2026).
  const offHomeByWords =
    newPersonalList && !waits && !(await feedApprovalOn()) && (await roleOf(identity)) === null && adultHintOf(hintTextsOf(decision.draft)) !== null;
  // An Update of a list people see may wait for staff, on its words and its pictures (src/updateReview.ts).
  // An author under a publish hold is not: their Update takes the list out of the feed, as before.
  const holdPossible = existingId !== null && approved !== null && !held && mayHoldUpdate({ on: await feedApprovalOn(), house: byline.speaker !== null, approved });
  const staffLater: Promise<boolean> = holdPossible ? roleOf(identity).then((role) => role !== null, () => false) : Promise.resolve(true);
  const weeklyLimit = newPersonalList ? readPublicListQuotaLimit(process.env.PUBLIC_LISTS_PER_SEVEN_DAYS) : null;
  const fastQuota = weeklyLimit === null ? null : decidePublicListQuota(
    publicListEvents((await db.collection(PUBLISH_LOCKS).doc(byline.uid).get()).get("publicListEvents")), weeklyLimit, Date.now(),
  );
  const alreadyPublished = newPersonalList && weeklyLimit === null
    ? (await collection.where("authorUid", "==", identity.uid).count().get()).data().count
    : 0;
  if (alreadyPublished >= MAX_LISTS_PER_AUTHOR || fastQuota?.allowed === false) {
    // A parallel first attempt may have committed after the initial retry lookup.
    const earlier = fromBoard === null ? null : await fromBoard.get();
    if (earlier && !earlier.empty) return answerRepeat(response, earlier.docs[0]);
    if (fastQuota?.allowed === false) refusePublicListQuota(response, fastQuota);
    else refuse(response, { ok: false, reason: "too_many_lists" });
    return;
  }

  // Which section, and which topic, settled before the pictures as well: a
  // refusal of either should cost nothing.
  const asked = readTopicRequest(source.topicId, source.newTopic, source.noTopic);
  if (!asked.ok) {
    refuseTopicRequest(response, asked.reason);
    return;
  }
  const placed = holdStaffMoves(readMovedByStaff(previous?.movedByStaff), { category: decision.draft.category, topic: asked.request });
  const section = await resolveSectionChoice(identity, placed.category, previous?.category ?? null);
  if (!section.ok) {
    response.status(400).json({ error: "That section does not take new lists", code: "INVALID", detail: "category" });
    return;
  }
  const attachment = await resolveAttachment(identity, placed.topic, section.category);
  if (attachment.kind === "refuse") {
    refuseAttachment(response, attachment.reason);
    return;
  }
  const implied = placed.topic.kind === "none"
    ? impliedTopic({
        request: placed.topic,
        viaTopic: section.viaTopic === undefined ? null : await liveTopic(section.viaTopic),
        chosenCategory: section.category,
        previous,
      })
    : null;

  // A new list is named before it is written. The pictures have to be copied
  // somewhere, and that somewhere is the list's own folder.
  const target = existingId ?? collection.doc().id;
  const nameSuffix = `_p_${randomUUID()}`;
  const pictureTools = realOutsideTools(identity.uid);

  // A board from before the list's pictures moved still shows their old addresses: the same cards, at the new ones.
  // Its cover and collage too (14.12.2026): the picture refresh no longer moves the base an author edits from.
  const moved = currentAddresses(previous?.items ?? []);
  for (const item of decision.draft.items) {
    const now = item.imageUrl === null ? undefined : moved.get(item.imageUrl);
    if (now !== undefined) item.imageUrl = now;
  }
  if (decision.draft.coverImageUrl !== null) decision.draft.coverImageUrl = moved.get(decision.draft.coverImageUrl) ?? decision.draft.coverImageUrl;
  decision.draft.coverImageUrls = decision.draft.coverImageUrls.map((url) => moved.get(url) ?? url);

  // The texts this would show over those people see now: what the check is asked about. Settled again as it is written.
  const notesBefore = existingId !== null && (approved?.cardNotes !== undefined || sentNotes.value !== null) ? await listNotesNow(existingId) : NO_LIST_NOTES;
  const { texts: notesAsked, hidden: hiddenAsked } = settleListNotes({ before: notesBefore, sent: sentNotes.value, isNew: existingId === null, previousItems: [], nextItems: [] });
  if (hiddenAsked.length > MAX_HIDDEN) return refuseNotes(response, { reason: "too_large", detail: "Too many hidden cards" });

  // What this Update is to the list its author sees (14.12.2026, Danylo: one press, no false "changed elsewhere"):
  // the same by meaning is answered "unchanged" and writes nothing, whatever the client knew; otherwise it is
  // written only over the version it was edited from, and an author who did not know that version, or edited an
  // older one, is shown the list as it is now, to compare. A waiting Update counts as the list (`asAuthorSees`).
  let sentForCompare: Parameters<typeof sameByMeaning>[0] | null = null;
  if (existingId !== null && previous !== null && approved !== null) {
    const placement = {
      category: attachment.kind === "none" ? implied?.category ?? section.category : attachment.category,
      proposedSection: attachment.kind === "none" && implied === null ? section.proposedSection ?? null : null,
      // A topic proposed now is never the one the list has.
      topicId: attachment.kind === "attach" ? attachment.topic.id : attachment.kind === "create" ? "\u0000new" : implied?.topicId ?? null,
    };
    const ownCopiesNow = committedOwnCopies(existingId, picturesWanted(decision.draft), [...imagesOf(previous), previous.coverImageUrl ?? null, ...(previous.previewImages ?? [])], pictureTools.bucket);
    const houseExtras = byline.speaker !== null && (
      decision.draft.items.some((item) => item.sent?.manual !== undefined) || source.coverAttribution !== undefined || source.listSource !== undefined
    );
    const sent = {
      draft: decision.draft,
      placement,
      anonymous: byline.speaker !== null || anonymityAfter(decision.draft.anonymous, previous),
      authorName: byline.name,
      ownCopies: ownCopiesNow,
      houseExtras,
    };
    sentForCompare = sent;
    // The author's own photographs compared by their copies are the same only while the copy is of the version in their folder.
    const used = new Map([...ownCopiesNow].filter(([id]) => decision.draft.items.some((item) => item.pictureId === id && item.imageUrl === null) || (decision.draft.coverPictureId === id && decision.draft.coverImageUrl === null)));
    if (sameListNotes(notesBefore, sentNotes.value, notesAsked) && sameByMeaning(sent, previous, moved) && (used.size === 0 || await ownCopiesCurrent(identity.uid, used))) {
      return unchangedUpdate(response, existingId, approved, previous, pendingBefore !== null, notesBefore);
    }
    if (baseRevision === null) return listDiffers(response, "baseUnknown", existingId, previous, approved, identity);
    if (staleForAuthor(baseRevision, previous, refusedBefore)) return listDiffers(response, "conflict", existingId, previous, approved, identity);
  }

  const outsideUrls = outsideAddressesIn(settle(decision.draft, new Map()), target, pictureTools.bucket);
  if (outsideUrls.length > MAX_OUTSIDE_PICTURES_PER_LIST) {
    refuse(response, { ok: false, reason: "too_large", detail: "Too many pictures from other sites" });
    return;
  }

  // Asked before the pictures, because it costs one call and no bytes, and
  // not waited for: the answer is a report about a list, made after the board
  // is stored, because there has to be a list to report.
  const words = wordsOf(decision.draft);
  const wordingLater: Promise<WordingVerdict | null> = byline.speaker === null && words.length >= ENOUGH_TO_JUDGE
    ? realModeration(words).catch(() => null)
    : Promise.resolve(null);
  const concernLater: Promise<WordingConcern> = wordingLater.then((wording) => (wording === null ? "none" : decideWordingConcern(wording)));
  // Texts new to the list are asked about apart, so its names are judged as before.
  const textsAsked = textsToAsk(notesBefore, sentNotes.value, notesAsked);
  const textsLater: Promise<TextsWhy | null> = checkTexts(identity.uid, textsAsked);
  const previousImages = (previous?.items ?? []).map((item) => {
    const url = (item as { imageUrl?: unknown } | null)?.imageUrl;
    return typeof url === "string" ? url : null;
  });
  const previousPictures = previous === null ? null : {
    items: previousImages.map((imageUrl) => ({ imageUrl })),
    coverImageUrl: previous.coverImageUrl ?? null,
    previewImages: previous.previewImages ?? [],
  };
  const committed = previousPictures === null ? new Map<string, string>() : committedOutsideCopies(previousPictures, outsideUrls, `published/${target}/`, pictureTools.bucket);

  // Each card's attribution, and copies of the catalogue pictures we may keep.
  const before = attributionsByPicture(previous?.items);
  const cards: CardPicture[] = decision.draft.items.map((item) => {
    // Only a picture of the person's own folder can say it came from another site.
    const { web, manual: _manual, ...sent } = item.sent ?? {};
    const told = { ...sent, ...(web && item.pictureId !== null ? { web } : {}) };
    // An editor's credit alone is not an attribution sent back.
    const sentBack = Object.keys(item.sent ?? {}).some((key) => key !== "manual");
    return {
      imageUrl: item.imageUrl,
      ...(item.credit ? { credit: item.credit } : {}),
      ...(sentBack ? { sent: told } : {}),
      ...(item.imageUrl !== null && before.has(storageMediaUrl(item.imageUrl)) ? { previous: before.get(storageMediaUrl(item.imageUrl)) } : {}),
    };
  });
  // The house's source, or undefined to keep the one it had; anybody else's is not read.
  let listSource: ListSource | null | undefined;
  if (byline.speaker !== null && source.listSource !== undefined) {
    const read = readListSource(source.listSource);
    if (read === "invalid") return void response.status(400).json({ error: LIST_SOURCE_RULE, code: "INVALID", detail: "listSource" });
    listSource = read;
  }
  // The house's editor may give a picture's author, licence and page; anybody else's are not read.
  // The cover's: decided, "cleared", or undefined to keep the one it had.
  let coverManual: ManualAttribution | CatalogueCredit | "cleared" | undefined;
  if (byline.speaker !== null) {
    // A cover credited to its title's catalogue page, as a topic's picture can be (second round, 15.11.2026).
    const coverCatalogue = catalogueCreditOf(source.coverAttribution);
    const coverRaw = coverCatalogue !== null ? null : source.coverAttribution === null ? { manual: false } : source.coverAttribution;
    const coverKnown = previous?.coverAttribution && "manual" in previous.coverAttribution ? previous.coverAttribution : null;
    const credits = await manualCredits(
      [...decision.draft.items.map((item) => item.sent?.manual), coverRaw],
      [...cards.map((card) => manualOf(card.previous)), coverKnown],
    );
    const wrong = credits.findIndex((one) => one !== null && typeof one === "object" && "error" in one);
    if (wrong >= 0) {
      const reason = (credits[wrong] as { error: string }).error;
      const where = wrong === decision.draft.items.length ? { cover: true } : { itemIndex: wrong };
      response.status(400).json({ error: "That credit cannot be kept: it needs a known licence and the page it stands on", code: "BAD_ATTRIBUTION", reason, ...where });
      return;
    }
    credits.slice(0, -1).forEach((one, at) => {
      const item = decision.draft.items[at]!;
      // A card without a picture has nothing to credit.
      if (one !== null && (item.imageUrl !== null || item.pictureId !== null)) cards[at]!.manual = one as ManualAttribution | "cleared";
    });
    const cover = credits[credits.length - 1];
    coverManual = coverCatalogue ?? (cover === null ? undefined : (cover as ManualAttribution | "cleared"));
  }
  clock.mark("checks");

  // The author's own pictures, the pictures from other sites and the face are
  // copied while Commons is asked, each looked at as before: none of them waits
  // for Commons or for another (19.11.2026: one after another they were most of
  // the four seconds). Every copy made for the list is listed in `saved` and
  // removed unless the list is written.
  const saved: string[] = [];
  const copies = { nameSuffix, onSaved: (path: string) => { saved.push(path); } };
  const ownWanted = picturesWanted(decision.draft);
  const ownCommitted = previousPictures === null ? new Map<string, string>() : committedOwnCopies(
    target, ownWanted, [...previousPictures.items.map((item) => item.imageUrl), previousPictures.coverImageUrl, ...previousPictures.previewImages], pictureTools.bucket,
  );
  const ownCopies = copyForPublication(
    identity.uid,
    target,
    ownWanted,
    undefined,
    { ...copies, committed: ownCommitted, charge: (looks) => chargeVision(identity.uid, "pictures", looks) },
  );
  const outsideCopies = copyOutside(`published/${target}/`, outsideUrls, pictureTools, { nameSuffix, committed });
  const faceCopy = checkedFace(byline.uid, byline.photoUrl, pictureTools);
  // Each is awaited below; one that fails before then must not count as unhandled.
  for (const started of [ownCopies, outsideCopies, faceCopy] as Promise<unknown>[]) started.catch(() => undefined);
  // A publication turned down from here waits for the copies under way, and removes the list's.
  const dropCopies = async (): Promise<void> => {
    const [, outsideDone] = await Promise.allSettled([ownCopies, outsideCopies, faceCopy]);
    const outsideSaved = outsideDone.status === "fulfilled" && outsideDone.value.ok ? outsideDone.value.saved : [];
    await Promise.all([...saved, ...outsideSaved].map((path) => pictureTools.remove(path).catch(() => undefined)));
  };

  // What the last snapshot already knew about a Commons file is not asked again.
  const knownBefore = commonsKnownBefore(cards);
  const files = commonsFilesOf(cards).filter((file) => !knownBefore.has(file));
  const commonsAsked = files.length > 0 && !isDemoEmulator() ? await askCommonsFully(files) : { found: new Map<string, CommonsDetails>(), unasked: 0, retryAfterMs: null };
  const commons = { ...commonsAsked, found: new Map([...knownBefore, ...commonsAsked.found]) };
  // The house waits for Commons' word: without its licence a picture is not copied and
  // stays a direct Wikimedia address, which Wikimedia refuses some apps.
  if (byline.speaker !== null && commons.unasked > 0) {
    await dropCopies();
    return wikimediaNotReady(response, "SOURCE_BUSY", commons.retryAfterMs, { busy: ["wikimedia"] });
  }
  const attributions = attributionsOf(cards, commons.found);
  // The house names where each new picture from another site was found.
  const withoutPage = byline.speaker === null ? null : firstWithoutPage(cards, attributions);
  if (withoutPage !== null) {
    await dropCopies();
    response.status(422).json({ error: "Say where this picture was found", code: "PICTURE_LINK_NEEDED", itemIndex: withoutPage });
    return;
  }
  decision.draft.items.forEach((item, at) => {
    const attribution = attributions[at];
    if (attribution) item.attribution = attribution;
  });
  // A heavy list keeps its cards before their attribution, and their catalogue addresses before copies.
  if (!snapshotFits(settle(decision.draft, new Map()))) decision.draft.items.forEach((item) => delete item.attribution);
  // Catalogue pictures we keep copies of (`config/pictureCopies`): the cards', the cover's and the collage's.
  const switches = await copySwitches();
  const settled = settle(decision.draft, new Map());
  const wantedCopies = [...new Set([...copiesWanted(cards, attributions, switches), ...coverCopiesWanted([settled.coverImageUrl, ...settled.previewImages], switches)])];
  const asCopied = withCatalogueCopies(settled, new Map(wantedCopies.map((url) => [url, addressOf(pictureTools.bucket, `published/${target}/${outsideName(url)}${nameSuffix}`)])));
  const catalogueUrls = snapshotFits(asCopied) ? wantedCopies : [];
  const catalogueCommitted = previousPictures === null ? new Map<string, string>() : committedOutsideCopies(previousPictures, catalogueUrls, `published/${target}/`, pictureTools.bucket);

  let outside: Awaited<typeof outsideCopies>;
  let authorPhotoUrl: string | null;
  let catalogue: Awaited<ReturnType<typeof copyCataloguePictures>>;
  try {
    [outside, authorPhotoUrl, catalogue] = await Promise.all([
      outsideCopies,
      faceCopy,
      copyCataloguePictures(`published/${target}/`, catalogueUrls, catalogueCopyTools(pictureTools), { nameSuffix, committed: catalogueCommitted }),
    ]);
  } catch (error) {
    await dropCopies();
    throw error;
  }
  if (!outside.ok) {
    // The catalogue copies made wait in the shared folder for the list sent again.
    await Promise.all([dropCopies(), keepCopiesForLater(catalogue.saved)]);
    if ("overDailyLimit" in outside) {
      response.status(429).json({ error: "Too many pictures from other sites today", code: "WEB_PICTURES_DAILY_LIMIT" });
      return;
    }
    response.status(422).json({
      error: "That picture cannot go in the feed",
      code: "PICTURE_REFUSED",
      because: outside.refused.because,
      imageUrl: outside.refused.url,
    });
    return;
  }

  // The house keeps every licensed catalogue picture as our copy, or publishes nothing yet.
  // Only the openly licensed (Commons, iNaturalist): another catalogue's picture not copied now stays its own address
  // and is copied by the daily upkeep (`pictureCopyUpkeep.ts`).
  const notCopied = byline.speaker === null ? [] : catalogueUrls.filter((url) => !catalogue.copies.has(url) && LICENSED_SOURCES.has(catalogueSourceOf(url) ?? ""));
  if (notCopied.length > 0) {
    console.warn(`House publication of ${target}: ${notCopied.length} of ${catalogueUrls.length} catalogue pictures not copied`);
    // The copies made are not fetched again: the next attempt takes them from the shared folder.
    await Promise.all([dropCopies(), keepCopiesForLater(catalogue.saved)]);
    return wikimediaNotReady(response, "PICTURES_NOT_COPIED", null, { imageUrls: notCopied });
  }

  // Attempt-specific names cannot overwrite the current snapshot or another
  // attempt's files. Until the transaction commits, all new copies are removed.
  saved.push(...outside.saved, ...catalogue.saved);
  const stored = await removeUnlessWritten(saved, (path) => pictureTools.remove(path), async () => {
    const outcomes = await ownCopies;
    clock.mark("pictures");
    const refused = refusedAmong(outcomes);
    if (refused.length > 0) {
      response.status(422).json({
        error: "That picture cannot go in the feed",
        code: "PICTURE_REFUSED",
        because: refused[0]!.because,
        refused,
      });
      return null;
    }

    const addresses = new Map(
      outcomes.filter((one) => one.ok).map((one) => [one.id, (one as { address: string }).address]),
    );
    const beforeAdoption = saved.length;
    const adoptionStart = Date.now();
    const adopted = await adoptForeignCopies(target, settle(decision.draft, addresses), { ...copies, previous: previousPictures });
    const adoption = { adoptionMs: Date.now() - adoptionStart, adoptedCopies: saved.length - beforeAdoption };
    const list = withCatalogueCopies(withCopies(adopted.list, outside.copies), catalogue.copies);
    if (decision.draft.coverImageUrls.length === 0) list.previewImages = automaticPreviews(list.items);
    // A cover staff gave the list stays while its author sends none of their own; theirs comes first (17.12.2026).
    const staffCover = previous?.coverByStaff === true && previous.coverImageUrl && list.coverImageUrl === null ? previous : null;
    if (staffCover !== null) list.coverImageUrl = staffCover.coverImageUrl;
    // A copy of a copy holds the original's pictures too, and goes with them.
    const ownNames = publishedNamesIn(target, [
      ...list.items.map((item) => item.imageUrl),
      list.coverImageUrl,
      ...list.previewImages,
    ]);
    const picturesFrom = await withTheirSources([...new Set([...adopted.picturesFrom, ...sourcesInNames(ownNames)])]);

    // A new topic is named here, with the list, so the two are written together.
    const topicRef = attachment.kind === "create" ? db.collection(TOPICS).doc() : null;
    const topicId = attachment.kind === "attach" ? attachment.topic.id : topicRef?.id ?? implied?.topicId ?? null;
    const topicName = attachment.kind === "attach"
      ? attachment.topic.name
      : attachment.kind === "create"
        ? attachment.name
        : implied?.topicName ?? null;
    // A topic decides the section: an approved one brings its own, a waiting
    // one holds the list under "other" until somebody has looked. So a list
    // with a topic never waits for a proposed section as well.
    const category = attachment.kind === "none" ? implied?.category ?? section.category : attachment.category;

    const document = {
      authorUid: byline.uid,
      authorName: byline.name,
      authorNameMissing: byline.nameMissing,
      authorPhotoUrl,
      title: list.title,
      titleLower: list.titleLower,
      // A title kept keeps its keys, translations and all; a new one starts from its own words.
      // Against the list readers see: a waiting Update's keys are not the list's.
      ...(approved?.title === list.title && approved.searchKeys !== undefined ? {} : searchFieldsFor([list.title])),
      category,
      proposedSection: attachment.kind === "none" && implied === null ? section.proposedSection : null,
      topicId,
      topicName,
      tiers: list.tiers,
      items: keptPictureFocus(list.items, decision.draft.items, previous?.items),
      itemCount: list.items.length,
      coverImageUrl: list.coverImageUrl,
      ...coverCreditFields(coverManual, list.coverImageUrl, previous),
      coverFocus: staffCover !== null ? staffCover.coverFocus ?? null : coverFocusAfter(list.coverFocus, list.coverImageUrl, previous),
      ...(staffCover !== null ? { coverByStaff: true } : previous?.coverByStaff === true ? { coverByStaff: FieldValue.delete() } : {}),
      ...listSourceFields(listSource, previous),
      previewImages: list.previewImages,
      // Whose published pictures this list holds copies of, so taking that list
      // down for its pictures takes them out of the copies too.
      picturesFrom,
      tierColors: list.tierColors,
      tierCounts: tierCountsOf(list.tiers.length, list.items),
      ...(boardUid === null ? {} : { boardUid }),
      ...(previous === null ? {} : { movedByStaff: stillMoved(placed.held, { category, topicId }) ?? FieldValue.delete() }),
      basedOn: publication.basedOn,
      anonymous: byline.speaker !== null || anonymityAfter(decision.draft.anonymous, previous),
      updatedAt: FieldValue.serverTimestamp(),
      // Replacing the contents replaces the snapshot, so it has not been looked
      // at. Merging without these left a shield for anything published behind it.
      // A list out of the feed stays out until somebody looks: republishing is not looking.
      underReview: previous?.underReview === true || held,
      reviewed: false,
    };

    if (!snapshotFits(document)) {
      refuse(response, { ok: false, reason: "too_large", detail: "The list is too heavy to store" });
      return null;
    }

    // Whether this Update waits for staff: its words, asked while the pictures were copied, and the
    // copies on the edge it shows, new now or carried from the Update that waited before.
    const shownNames = new Set(publishedNamesIn(target, [...document.items.map((item) => item.imageUrl), document.coverImageUrl, ...document.previewImages]));
    const newEdges = [
      ...outcomes.flatMap((one) => (one.ok && one.edge ? [{ address: one.address, verdict: one.edge }] : [])),
      ...(outside.edges ?? []),
    ].flatMap((edge) => publishedNamesIn(target, [edge.address]).map((name) => ({ name, verdict: edge.verdict as SafeSearchVerdict | null })));
    const carried = (pendingBefore?.edgeNames ?? []).filter((name) => !newEdges.some((edge) => edge.name === name)).map((name) => ({
      name,
      verdict: (pendingBefore?.why.pictures.find((one) => one.name === name) ?? null) as SafeSearchVerdict | null,
    }));
    // A copy this Update shows that readers do not see now, and that was not looked at in this request,
    // says by its own mark whether it is on the edge: a refused or replaced Update's copy kept for a month,
    // or a copy taken from another list's folder (a copy keeps its file's metadata).
    const folder = `published/${target}/`;
    const lookedNow = new Set([...newEdges, ...carried].map((edge) => edge.name));
    for (const one of outcomes) if (one.ok && one.looked) publishedNamesIn(target, [one.address]).forEach((name) => lookedNow.add(name));
    for (const path of [...outside.saved, ...catalogue.saved]) if (path.startsWith(folder)) lookedNow.add(path.slice(folder.length));
    const approvedShown = new Set(shownNamesOf(target, approved));
    const unread = holdPossible ? [...shownNames].filter((name) => !approvedShown.has(name) && !lookedNow.has(name)) : [];
    const marked = await edgesMarkedIn(folder, unread);
    const edgesShown = [...newEdges, ...carried, ...marked].filter((edge) => shownNames.has(edge.name));
    const [wording, textsWhy] = holdPossible ? await Promise.all([wordingWithin(wordingLater), textsLater]) : [null, null];
    const holdThis = holdPossible && holdsUpdate({ on: true, staff: await staffLater, house: false, approved: approved!, wording, edgeNames: edgesShown.map((edge) => edge.name), texts: textsWhy });
    const why = whyOf(wording, edgesShown, textsWhy);

    // One transaction, so a new topic's name is reserved with the topic as a
    // moderator's is, and two claims to one name meet in one document. A name
    // somebody else's topic already holds stays theirs; this one waits beside
    // it, as waiting twins always have, for a moderator to merge.
    // The e2e has the account erased here, after its sign-in was checked, as another phone could.
    if (isDemoEmulator() && document.title.includes(E2E_ERASED_DURING_WRITE)) await markErased(identity.uid);
    // The e2e has the list hidden here, as a weighty report arriving meanwhile would (QA Д2).
    if (isDemoEmulator() && existingId && (await db.collection(E2E_HIDE_DURING_WRITE_MARKS).doc(existingId).get()).exists) {
      await collection.doc(existingId).update({ underReview: true });
    }
    let revision = 0;
    // The cards' own texts as this leaves them, or as the answer given again finds them.
    let notesAfter = NO_LIST_NOTES;
    // The same Update, written by its first sending: its answer is given again.
    const writtenBefore: { stored: StoredList | null; waiting: boolean; revision: number } = { stored: null, waiting: false, revision: 0 };
    const earlier = await db.runTransaction(async (transaction) => {
      // An erasure that began since the sign-in was checked: nothing of this account is written now.
      if (await erasedWithin(transaction, identity.uid)) return ACCOUNT_ERASED;
      // A topic the list joins now is there as it is written, or the list waits for the next try (Codex audit PX17, B15).
      const joins = !(holdThis && existingId) && !(topicRef !== null && attachment.kind === "create") && topicId !== null && topicId !== (approved?.topicId ?? null);
      if (joins && (await joinsGoneTopic(transaction, topicId))) return PUBLICATION_CHANGED;
      // The same board's first request got here first: its list stands, and this one writes nothing.
      if (fromBoard !== null) {
        const there = await transaction.get(fromBoard);
        if (!there.empty) return there.docs[0];
      }
      // The house's translations stay with a replaced list, as far as it still shows what they translate.
      const current = existingId ? (await transaction.get(collection.doc(existingId))).data() : null;
      // The Update waiting now, if any: its author's version of the list (src/updateReview.ts).
      const pendingNow = pendingRef === null ? null : readPendingUpdate((await transaction.get(pendingRef)).data());
      const refusedNow = readRefusedMark(current?.updateRefused);
      const notesNow = existingId && (current?.cardNotes !== undefined || sentNotes.value !== null) ? await readListNotes(transaction, existingId) : NO_LIST_NOTES;
      notesAfter = notesNow;
      const settledNotes = settleListNotes({
        before: notesNow, sent: sentNotes.value, isNew: !existingId, previousItems: (current as StoredList | null)?.items ?? [], nextItems: document.items,
      });
      // A card its author let be shown again since was not asked about: it waits for the next Update.
      const askedOf = new Set(notesAsked.map((one) => one.card));
      const textsNow = sentNotes.value === null ? settledNotes.texts : settledNotes.texts.filter((one) => askedOf.has(one.card));
      const seenNow = current ? asAuthorSees(current, pendingNow) : current;
      if (existingId && seenNow) {
        const writtenAt = updatedBefore(seenNow, updateKey, sentKey);
        if (writtenAt !== null) {
          writtenBefore.stored = seenNow as StoredList;
          writtenBefore.waiting = pendingNow !== null;
          writtenBefore.revision = writtenAt;
          return UPDATED_ALREADY;
        }
        // Written since this request read it: the same as what was sent (two presses of one board) is `unchanged`;
        // otherwise the author is shown it, as when the list was older to begin with.
        if (baseRevision === null || staleForAuthor(baseRevision, seenNow, refusedNow)) {
          const same = sentForCompare !== null && sameListNotes(notesNow, sentNotes.value, textsNow) && sameByMeaning(sentForCompare, seenNow, currentAddresses((seenNow as StoredList).items ?? []));
          return { changed: seenNow as StoredList, approvedNow: current as StoredList, same };
        }
      }
      if (existingId && JSON.stringify(current?.updatedAt ?? null) !== JSON.stringify(approved?.updatedAt ?? null)) return PUBLICATION_CHANGED;
      if (existingId && revisionOf(current) !== revisionOf(approved)) return PUBLICATION_CHANGED;
      if (existingId && (pendingNow?.revision ?? null) !== (pendingBefore?.revision ?? null)) return PUBLICATION_CHANGED;
      if (resolved.boardUid) {
        const privateBoard = await transaction.get(db.collection("accounts").doc(identity.uid).collection("boards").doc(resolved.boardUid));
        const known = boardLineage(privateBoard.data());
        if (known !== null && known !== resolved.lineageId) return SOURCE_CHANGED;
      }
      // The preflight and the write must agree about the exact source snapshot.
      if (resolved.sourceId) {
        const original = await transaction.get(collection.doc(resolved.sourceId));
        const data = original.data() as StoredList | undefined;
        if (!data || (data.updatedAt?.toMillis() ?? 0) !== resolved.version || JSON.stringify(sourceList(original.id, data)) !== resolved.sourceState || (data.underReview === true && data.authorUid !== identity.uid)) return SOURCE_CHANGED;
      }
      // A person's list staff translated keeps them too, as far as it still shows what they translate (17.12.2026).
      const keptTranslations = existingId && (byline.speaker !== null || current?.translations !== undefined)
        ? pruneTranslations(current?.translations, translatableStrings(list)).translations
        : null;
      revision = existingId ? nextRevisionAfter(current, pendingNow, refusedNow) : revisionOf(current) + 1;
      // Held, the texts people see stay, without what its author just hid; the Update's own wait with it.
      const notesNext = nextListNotes(notesNow, {
        show: settledNotes.show,
        hidden: settledNotes.hidden,
        shown: holdThis ? notesNow.shown : textsNow,
        waiting: holdThis && notesNow.version > 0 ? textsNow : null,
        ...(holdThis ? notesNow.unjudged && { unjudged: true } : textsAsked.length > 0 && { unjudged: true }),
      });
      const cardNotes = notesOnList(notesNext);
      notesAfter = notesNext;
      const fields = {
        ...(keptTranslations === null ? document : { ...document, translations: keptTranslations }),
        ...(cardNotes === undefined ? {} : { cardNotes }),
        collageVersion: collageVersionForWrite(current),
        ...(holdThis ? {} : await selectedByteFields(current, document, saved)),
        revision,
        sentKey,
        ...(existingId && updateKey !== null ? { updateKeys: updateKeysAfter(current, updateKey, revision, sentKey) } : {}),
        // Hidden since this request first read the list (a weighty report, staff): it stays hidden. Before, the
        // flag read before the transaction was written back over the hiding (QA Д2, 03.12.2026).
        ...(current?.underReview === true ? { underReview: true } : {}),
      };
      // A new Update of the author's ends the wait of the one before and any refusal's mark.
      const write = existingId ? { ...fields, pendingUpdate: FieldValue.delete(), updateRefused: FieldValue.delete(), ...contentWritten() } : { ...fields, publishedAt: FieldValue.serverTimestamp(), takeCount: 0, rankingCount: 0, ...newPopularFields(fields as unknown as StoredList), ...(waits ? { awaitingApproval: true } : {}), ...(offHomeByWords ? { offHome: true } : {}) };
      // Held, the Update is kept apart and the list is left as it is but for the mark its author sees.
      const pendingWrite = holdThis && existingId ? (() => {
        const { list: waiting, cleared } = pendingFieldsOf(document);
        return {
          listId: existingId,
          authorUid: byline.uid,
          revision,
          sentKey,
          approvedRevision: revisionOf(current),
          list: waiting,
          cleared,
          why,
          edgeNames: edgesShown.map((edge) => edge.name),
          ...(notesNext.waiting === null ? {} : { noteCards: placesOf(notesNext.waiting) }),
          sawMovedByStaff: current?.movedByStaff ?? null,
          submittedAt: FieldValue.serverTimestamp(),
        };
      })() : null;
      if (pendingWrite !== null ? !snapshotFits(pendingWrite) : !snapshotFits({ ...current, ...write })) return PUBLISHED_TOO_HEAVY;
      const reserve = topicRef !== null && attachment.kind === "create"
        ? (await topicNameTaken(transaction, attachment.nameLower, null)) === null
        : false;
      // The claim and list creation commit together. Retries/Rankings/updates never reach a claim.
      if (newPersonalList) {
        const lock = db.collection(PUBLISH_LOCKS).doc(byline.uid);
        if (weeklyLimit === null) {
          const claimed = await claimListSlot({
            readLock: async () => void (await transaction.get(lock)),
            countLists: async () => (await transaction.get(collection.where("authorUid", "==", byline.uid).count())).data().count,
            // Retain earlier rolling history if a configured policy was temporarily switched off.
            writeLock: () => void transaction.set(lock, { lastPublishAt: FieldValue.serverTimestamp() }, { merge: true }),
          });
          if (!claimed) return TOO_MANY_LISTS;
        } else {
          const quota = await claimPublicListQuota({
            readEvents: async () => publicListEvents((await transaction.get(lock)).get("publicListEvents")),
            writeEvents: (events) => void transaction.set(lock, { publicListEvents: events, lastPublishAt: FieldValue.serverTimestamp() }, { merge: true }),
          }, weeklyLimit, Date.now());
          if (!quota.allowed) return { quota };
        }
      }
      // The topics' counts of lists follow the list: off the one it leaves, onto
      // the one it joins, and a new topic starts at one. A held Update moves no
      // count until it is approved; a topic it proposes starts at none.
      const previousTopic = approved?.topicId ?? null;
      if (pendingWrite === null && previousTopic !== null && previousTopic !== topicId) {
        transaction.update(db.collection(TOPICS).doc(previousTopic), { listCount: FieldValue.increment(-1) });
      }
      if (topicRef !== null && attachment.kind === "create") {
        transaction.set(topicRef, {
          name: attachment.name,
          nameLower: attachment.nameLower,
          names: {},
          ...searchFieldsFor([attachment.name]),
          section: null,
          status: "pending",
          requestedSection: attachment.requestedSection,
          createdBy: identity.uid,
          proposerName: identity.name ?? "Anonymous",
          ...(document.anonymous ? { proposedAnonymously: true } : {}),
          createdAt: FieldValue.serverTimestamp(),
          decidedAt: null,
          decidedBy: null,
          listCount: 1,
          followerCount: 0,
          mergedInto: null,
          ...(pendingWrite !== null ? { listCount: 0 } : {}),
        });
        if (reserve) reserveTopicName(transaction, attachment.nameLower, topicRef.id);
      } else if (pendingWrite === null && topicId !== null && topicId !== previousTopic) {
        transaction.update(db.collection(TOPICS).doc(topicId), { listCount: FieldValue.increment(1) });
      }
      if (byline.speaker !== null) {
        // Who spoke for the house lives here and nowhere a reader can reach.
        const what = existingId ? "list.editorial_edit" : "list.editorial_publish";
        auditInTransaction(transaction, auditEntry(identity.uid, byline.speaker, what, `${PUBLISHED}/${target}`, null, { title: list.title, category: document.category }));
      }
      writeListNotes(transaction, target, byline.uid, notesNow, notesNext);
      if (pendingWrite !== null && existingId && pendingRef !== null) {
        transaction.set(pendingRef, pendingWrite);
        transaction.set(collection.doc(existingId), {
          ...(cardNotes === undefined ? {} : { cardNotes }),
          pendingUpdate: { revision, at: FieldValue.serverTimestamp() },
          updateRefused: FieldValue.delete(),
          ...(updateKey !== null ? { updateKeys: updateKeysAfter(current, updateKey, revision, sentKey) } : {}),
        }, { merge: true });
        return null;
      }
      // A clean Update replaces one that waited.
      if (pendingNow !== null && pendingRef !== null) transaction.delete(pendingRef);
      if (existingId && keptTranslations !== null) {
        // Named fields are written whole, so a translation dropped here does not survive in a merge.
        transaction.set(collection.doc(existingId), write, { mergeFields: Object.keys(write) });
      } else if (existingId) {
        mergePublished(transaction, collection.doc(existingId), write);
      } else {
        // Only on a new list: republishing merges, and a count written here would
        // reset it. Taking is about the list, not the snapshot.
        transaction.set(collection.doc(target), write);
      }
      return null;
    });
    if (earlier === ACCOUNT_ERASED) {
      // What this request copied for an erased account goes: a new list's folder, or its own list's, which the
      // erasure takes anyway (a house list a staff member was editing keeps its own), and the faces it may have copied.
      if (!existingId || approved?.authorUid === identity.uid) await discardPublished(target);
      await dropFacesOfErased(identity.uid);
      response.status(401).json(ACCOUNT_ERASED_BODY);
      return null;
    }
    if (earlier === PUBLICATION_CHANGED) {
      response.status(409).json({ error: "The list changed while publishing. Try again.", code: "PUBLICATION_CHANGED" });
      return null;
    }
    if (earlier === SOURCE_CHANGED) {
      publicationRefused(response, { code: "LIST_CHANGED" });
      return null;
    }
    if (earlier === UPDATED_ALREADY) {
      if (writtenBefore.stored !== null && existingId !== null) updatedAlready(response, existingId, writtenBefore.stored, writtenBefore.waiting, writtenBefore.revision, notesAfter);
      return null;
    }
    if (earlier !== null && typeof earlier === "object" && "changed" in earlier) {
      const { changed, approvedNow, same } = earlier as { changed: StoredList; approvedNow: StoredList; same: boolean };
      if (existingId !== null && same) unchangedUpdate(response, existingId, approvedNow, changed, pendingNowOf(changed), notesAfter);
      else if (existingId !== null) listDiffers(response, baseRevision === null ? "baseUnknown" : "conflict", existingId, changed, approvedNow, identity);
      return null;
    }
    if (earlier === PUBLISHED_TOO_HEAVY) {
      refuse(response, { ok: false, reason: "too_large", detail: "The list is too heavy to store" });
      return null;
    }
    if (earlier !== null && typeof earlier === "object" && "quota" in earlier) {
      refusePublicListQuota(response, earlier.quota);
      return null;
    }
    if (earlier !== null) {
      // Its pictures were copied into a folder no list names.
      await discardPublished(target);
      if (earlier === TOO_MANY_LISTS) {
        response.status(409).json({ error: "Too many published lists", code: "TOO_MANY_LISTS" });
        return null;
      }
      answerRepeat(response, earlier);
      return null;
    }
    return { document, topicId, addresses, revision, holdThis, adoption, notesAfter };
  });
  if (stored === null) return;
  clock.mark("written");
  const { document, topicId, addresses, revision, holdThis } = stored;
  const dropped = { ...(outside.dropped > 0 ? { droppedPictures: outside.dropped } : {}), ...notesInAnswer(stored.notesAfter) };
  if (holdThis && existingId) {
    return await answerHeldUpdate(response, {
      listId: existingId,
      revision,
      topicId,
      underReview: document.underReview,
      dropped,
      approved: approved!,
      replaced: pendingBefore,
      shown: [...document.items.map((item) => item.imageUrl), document.coverImageUrl, ...document.previewImages],
      publishHold: held ? () => noteHeld(existingId, document.title, identity, document.anonymous, hold.get("listTitle") as string | undefined) : null,
      stages: () => ({ ...clock.stages(), ...stored.adoption }),
    });
  }
  // Catalogue pictures that had no time to be copied (a slow catalogue) are copied within the quarter of an hour.
  const leftToCopy = catalogueUrls.filter((url) => !catalogue.copies.has(url)).length;
  // What follows the write needs nothing from each other, so it goes at once,
  // and all of it is done before the answer: an instance may stop once it has answered.
  const after: Promise<unknown>[] = [
    leftToCopy > 0 ? queuePictureCopies(target, leftToCopy) : Promise.resolve(),
    // Texts nobody checked are looked at by staff: with the list when it waits for them anyway, else in the queue.
    Promise.all([concernLater, textsLater]).then(([concern, texts]) => noteWordingConcern(target, revision, document.title, identity, concern, document.anonymous, waits && texts?.sexual === null ? null : texts))
      .then((mark) => (textsAsked.length > 0 && mark !== "changed" ? markTextsJudged(target, stored.notesAfter.version) : undefined)),
    held ? noteHeld(target, document.title, identity, document.anonymous, hold.get("listTitle") as string | undefined) : Promise.resolve(),
  ];
  // The site's small copies of the pictures this revision shows and the one before did not, and its new
  // collage, made before anybody opens it (src/pictureWarm.ts, 28.11.2026). Only queued here; never
  // fails the publication.
  // Against what readers saw: an Update that waited before was never warmed.
  const approvedImages = imagesOf(approved);
  const cardsBefore = new Set(warmPathsOf(approvedImages));
  const previewsBefore = new Set(warmPathsOf(approved?.previewImages ?? []));
  after.push(queuePictureWarm({
    listId: target,
    revision,
    cards: warmPathsOf(document.items.map((item) => item.imageUrl)).filter((path) => !cardsBefore.has(path)),
    previews: warmPathsOf(document.previewImages).filter((path) => !previewsBefore.has(path)),
    linkLanguages,
  }));
  if (existingId) {
    // The board was edited for a month; the copies it no longer names are retired, not removed:
    // other people's boards, rankings and Continue entries may still show them (20.11.2026).
    const job: PublishAfterJob = {
      listId: existingId,
      revision,
      keep: [...new Set([
        ...addresses.keys(),
        ...publishedNamesIn(existingId, [
          ...document.items.map((item) => item.imageUrl),
          document.coverImageUrl,
          ...document.previewImages,
        ]),
      ])],
      // What readers saw and what a waiting Update showed: either may be retired now.
      previous: [...new Set(publishedNamesIn(existingId, [
        ...previousImages,
        previous?.coverImageUrl,
        ...(previous?.previewImages ?? []),
        ...approvedImages,
        approved?.coverImageUrl,
        ...(approved?.previewImages ?? []),
      ]))],
      credits: { anonymous: document.anonymous, authorUid: byline.uid, authorName: document.authorName },
    };
    // A new name or a change of anonymity reaches every copy before the answer, as before; the rest
    // follows the answer (src/publishAfter.ts, 26.11.2026), or is done here when it cannot be queued.
    const bylineChanged = approved === null || isAnonymous(approved) !== document.anonymous || approved.authorName !== document.authorName || approved.authorUid !== byline.uid;
    if (bylineChanged) after.push(syncCredits(existingId, document.anonymous, byline.uid, document.authorName));
    after.push(queuePublishAfter(job).then((queued) => (queued ? undefined : doPublishAfter(job, {
      readList: async () => ({ revision, names: [] }),
      syncCredits: (listId, anonymous, authorUid, authorName) => (bylineChanged ? Promise.resolve() : syncCredits(listId, anonymous, authorUid, authorName)),
      retire: (listId, keeping, candidates) => retireUnusedPublished(listId, keeping, candidates),
    }))));
  }
  const failed = (await Promise.allSettled(after)).find((one): one is PromiseRejectedResult => one.status === "rejected");
  if (failed) throw failed.reason;
  clock.mark("after");
  // One line per publication, no names: where its time went.
  console.log(`Publish timing ${JSON.stringify({ kind: existingId ? "update" : "new", own: picturesWanted(decision.draft).length, outside: outsideUrls.length, catalogue: catalogueUrls.length, ...clock.stages(), ...stored.adoption })}`);
  if (existingId) {
    response.status(200).json({ id: existingId, topicId, underReview: document.underReview, revision, outcome: "updated", ...dropped, ...(previous !== null && awaitsApproval(previous) ? { awaitingApproval: true } : {}) });
    return;
  }
  if (waits) noteCommunityReview("approval", target);
  response.status(201).json({ id: target, topicId, underReview: document.underReview, revision, ...dropped, ...(waits ? { awaitingApproval: true } : {}) });
}

/**
 * A house publication that waits for Commons (`SOURCE_BUSY`: it could not be asked
 * about the licences) or for copies of its pictures (`PICTURES_NOT_COPIED`): nothing
 * was written, and the same body may be sent again at `retryAt`.
 */
function wikimediaNotReady(response: Response, code: "SOURCE_BUSY" | "PICTURES_NOT_COPIED", retryAfterMs: number | null, extra: Record<string, unknown>): void {
  const waitMs = Math.min(Math.max(retryAfterMs ?? HOUSE_PICTURE_RETRY_MS, 1000), 3_600_000);
  response.setHeader("Retry-After", String(Math.ceil(waitMs / 1000)));
  response.setHeader("Cache-Control", "no-store");
  response.status(503).json({ error: "Wikimedia did not give all the pictures yet; nothing was published. Try again in a minute.", code, retryAt: Date.now() + waitMs, ...extra });
}

const HOUSE_PICTURE_RETRY_MS = 60_000;
const LICENSED_SOURCES: ReadonlySet<string> = new Set(["wikimedia", "inaturalist"]);

/**
 * The answer the Update already written gave: sent again after a lost answer, it is not refused as stale.
 * [waiting]: it was held for staff, and still is. [writtenAt]: the revision it wrote; the list's own when only
 * its pictures' addresses moved since, which leaves the content that Update's.
 */
function updatedAlready(response: Response, id: string, stored: StoredList, waiting: boolean, writtenAt: number, notes: ListNotes): void {
  const revision = writtenAt >= contentRevisionOf(stored) ? revisionOf(stored) : writtenAt;
  response.status(200).json({ id, topicId: stored.topicId ?? null, underReview: stored.underReview === true, revision, outcome: "updated", ...notesInAnswer(notes), ...(awaitsApproval(stored) ? { awaitingApproval: true } : {}), ...(waiting ? { updateUnderReview: true } : {}) });
}

/** Whether a list as its author sees it is a waiting Update (`asAuthorSees` over a `pendingUpdate`). */
function pendingNowOf(seen: StoredList): boolean {
  return seen.pendingUpdate !== undefined && seen.pendingUpdate !== null;
}

/** An Update that says what the list already says ([seen], as its author sees it): nothing was written. */
function unchangedUpdate(response: Response, id: string, approved: StoredList, seen: StoredList, waiting: boolean, notes: ListNotes): void {
  response.status(200).json({
    id,
    topicId: seen.topicId ?? null,
    underReview: approved.underReview === true,
    revision: revisionOf(seen),
    outcome: "unchanged",
    ...notesInAnswer(notes),
    ...(awaitsApproval(approved) ? { awaitingApproval: true } : {}),
    ...(waiting ? { updateUnderReview: true } : {}),
  });
}

/**
 * An Update that says something else than the list, edited from an older version of it ("conflict") or from one
 * the client does not know ("baseUnknown"): nothing was written, and the author is shown the list as they see it
 * now (a waiting Update over it), as `GET /lists/{id}` gives it them, to compare with theirs.
 */
function listDiffers(response: Response, outcome: "conflict" | "baseUnknown", id: string, seen: StoredList, approved: StoredList, reader: Identity): void {
  response.setHeader("Cache-Control", "no-store");
  response.status(409).json({
    error: "The list changed since it was opened. Load it again.",
    code: "LIST_CHANGED",
    outcome,
    revision: revisionOf(seen),
    published: { ...detailOf(id, seen, reader, null), ...authorMarks(approved) },
  });
}

/** The cards' picture addresses of a stored list, one per card (null for none). */
function imagesOf(list: { items?: unknown[] } | null | undefined): (string | null)[] {
  return (list?.items ?? []).map((item) => {
    const url = (item as { imageUrl?: unknown } | null)?.imageUrl;
    return typeof url === "string" ? url : null;
  });
}

/** The copies in `published/{listId}/` a stored list (or a waiting version of it) shows. */
function shownNamesOf(listId: string, list: { items?: unknown[]; coverImageUrl?: unknown; previewImages?: unknown } | null | undefined): string[] {
  const previews = Array.isArray(list?.previewImages) ? (list!.previewImages as unknown[]).filter((url): url is string => typeof url === "string") : [];
  const cover = typeof list?.coverImageUrl === "string" ? list.coverImageUrl : null;
  return [...new Set(publishedNamesIn(listId, [...imagesOf(list), cover, ...previews]))];
}

/**
 * An Update held for staff is answered (src/updateReview.ts): the list is as it was for everybody, and
 * `updateUnderReview` tells its author. The copies a waiting Update it replaced showed, and nothing shows
 * now, are retired. Nothing is warmed, credited again or retired from the list until it is approved.
 */
async function answerHeldUpdate(response: Response, held: {
  listId: string;
  revision: number;
  topicId: string | null;
  underReview: boolean;
  dropped: { droppedPictures?: number } & ReturnType<typeof notesInAnswer>;
  approved: StoredList;
  replaced: PendingUpdate | null;
  shown: (string | null)[];
  publishHold: (() => Promise<void>) | null;
  stages: () => Record<string, number>;
}): Promise<void> {
  const after: Promise<unknown>[] = [held.publishHold === null ? Promise.resolve() : held.publishHold()];
  if (held.replaced !== null) {
    const keeping = [...shownNamesOf(held.listId, held.approved), ...publishedNamesIn(held.listId, held.shown)];
    after.push(retireUnusedPublished(held.listId, keeping, shownNamesOf(held.listId, held.replaced.list as { items?: unknown[] })));
  }
  const failed = (await Promise.allSettled(after)).find((one): one is PromiseRejectedResult => one.status === "rejected");
  if (failed) throw failed.reason;
  noteCommunityReview("update", held.listId);
  console.log(`Publish timing ${JSON.stringify({ kind: "held", ...held.stages() })}`);
  response.status(200).json({ id: held.listId, topicId: held.topicId, underReview: held.underReview, revision: held.revision, outcome: "updated", ...held.dropped, updateUnderReview: true });
}

const TOO_MANY_LISTS = "too_many_lists";
const SOURCE_CHANGED = "source_changed";
const PUBLISHED_TOO_HEAVY = "published_too_heavy";
const PUBLICATION_CHANGED = "publication_changed";
const UPDATED_ALREADY = "updated_already";
const ACCOUNT_ERASED = "account_erased";

/** An erased account's faces (`avatars/{uid}/`), deleted again after a write it began copied one in. */
async function dropFacesOfErased(uid: string): Promise<void> {
  await getStorage().bucket().deleteFiles({ prefix: `avatars/${uid}/`, force: true });
}

function publicListEvents(value: unknown): number[] {
  return Array.isArray(value) ? value.filter((at): at is number => typeof at === "number") : [];
}

function refusePublicListQuota(response: Response, quota: Extract<PublicListQuota, { allowed: false }>): void {
  response.setHeader("Retry-After", String(Math.max(1, Math.ceil((quota.retryAt - Date.now()) / 1000))));
  response.status(409).json({ error: "You can publish another new list later", code: "TOO_MANY_LISTS", retryAt: quota.retryAt });
}

function answerRepeat(response: Response, earlier: FirebaseFirestore.QueryDocumentSnapshot): void {
  response.status(200).json({ id: earlier.id, topicId: (earlier.data() as StoredList).topicId ?? null, existing: true, revision: revisionOf(earlier.data()), ...(awaitsApproval(earlier.data()) ? { awaitingApproval: true } : {}) });
}

/**
 * Every copy credits this list as it now is: by nobody while it is
 * anonymous, by its author while it is not. Asked of every copy on every
 * republish, so a rewrite cut short by a timeout is finished by the next one.
 */
export async function syncCredits(listId: string, anonymous: boolean, authorUid: string, authorName: string): Promise<void> {
  const credit = anonymous
    ? { "basedOn.authorUid": "", "basedOn.authorName": "" }
    : { "basedOn.authorUid": authorUid, "basedOn.authorName": authorName };
  await inPages(PUBLISHED, "basedOn.id", listId, ["basedOn"], WRITES_PER_BATCH, (batch, doc) => {
    const stored = shownCredit(doc.get("basedOn"));
    if (stored === null || !creditNeedsRewrite(stored, anonymous)) return false;
    batch.update(doc.ref, credit);
    return true;
  });
}

/** The copies (`published/{listId}/` names) a stored list names now: its cards', its cover and its collage's. */
export function listNamesNow(listId: string, data: Record<string, unknown>): string[] {
  const items = Array.isArray(data.items) ? (data.items as { imageUrl?: unknown }[]) : [];
  const previews = Array.isArray(data.previewImages) ? (data.previewImages as unknown[]) : [];
  const urls = [...items.map((item) => item?.imageUrl), data.coverImageUrl, ...previews].filter((url): url is string => typeof url === "string");
  return publishedNamesIn(listId, urls);
}

/** What the deciding needs to know about the list a board was saved from. */
type PublicationResolution = { publication: Publication; sourceId?: string; version?: number; sourceState?: string; boardUid?: string; lineageId?: string | null } | { code: "LIST_CHANGED" | "INVALID"; detail?: string; version?: number } | { code: "RANK_INSTEAD"; listId: string };

const PUBLICATION_REFUSALS: Record<Extract<PublicationResolution, { code: string }>["code"], string> = {
  INVALID: "Invalid publication origin",
  LIST_CHANGED: "The original list changed. Load it again.",
  RANK_INSTEAD: "That is somebody else's list: show your ranking of it instead",
};

function publicationRefused(response: Response, refusal: Extract<PublicationResolution, { code: string }>): void {
  response.status(refusal.code === "INVALID" ? 400 : 409).json({ error: PUBLICATION_REFUSALS[refusal.code], ...refusal });
}

function sourceList(id: string, data: StoredList): SourceList {
  return { id, authorUid: data.authorUid, title: data.title, authorName: data.authorName,
    anonymous: isAnonymous(data), underReview: data.underReview === true,
    items: (data.items as Card[]) ?? [], tiers: (data.tiers as SourceList["tiers"]) ?? [], ...(data.translations ? { translations: data.translations } : {}) };
}

async function resolvePublication(identity: Identity, body: Record<string, unknown>, draft: PublishDraft): Promise<PublicationResolution> {
  const boardUid = readBoardUid(body.boardUid);
  // A client that omits its local provenance still has the private board's source.
  const board = boardUid ? await getFirestore().collection("accounts").doc(identity.uid).collection("boards").doc(boardUid).get() : null;
  const storedOrigin = board?.get("origin") as { listId?: unknown; version?: unknown } | undefined;
  const knownLineage = boardLineage(board?.data());
  const askedLineage = readTakenFrom(body.takenFrom);
  if (knownLineage !== null && askedLineage !== null && knownLineage !== askedLineage) return { code: "INVALID", detail: "takenFrom" };
  const takenFrom = knownLineage ?? askedLineage;
  const version = body.sourceVersion ?? storedOrigin?.version;
  if (draft.items.some((item) => item.sourceIndex !== undefined) && (version === undefined || version === null)) return { code: "INVALID", detail: "sourceVersion" };
  if (version !== undefined && version !== null && (!Number.isSafeInteger(version) || (version as number) < 0 || takenFrom === null)) return { code: "INVALID", detail: "sourceVersion" };
  if (body.takenFrom !== undefined && body.takenFrom !== null && readTakenFrom(body.takenFrom) === null) return { code: "INVALID", detail: "takenFrom" };
  const lineage = { ...(boardUid === null ? {} : { boardUid }), lineageId: takenFrom };
  if (takenFrom === null) return { publication: { kind: "list", basedOn: null }, ...lineage };
  const doc = await getFirestore().collection(PUBLISHED).doc(takenFrom).get();
  const data = doc.exists ? (doc.data() as StoredList) : null;
  const currentVersion = data?.updatedAt?.toMillis() ?? 0;
  if (data?.underReview === true && data.authorUid !== identity.uid) return { code: "LIST_CHANGED" };
  if (version !== undefined && version !== null && (data === null || version !== currentVersion)) return { code: "LIST_CHANGED", version: currentVersion };
  const original = data === null ? null : sourceList(doc.id, data);
  // A board made before the list's pictures moved shows their old addresses: the same cards.
  const moved = original === null ? new Map<string, string>() : currentAddresses(original.items);
  for (const item of draft.items) {
    const now = item.imageUrl === null ? undefined : moved.get(item.imageUrl);
    if (now !== undefined) item.imageUrl = now;
  }
  const publication = decidePublication({ takenFrom, source: original, callerUid: identity.uid, ...draft });
  // Somebody else's list with other cards, title or tiers: a ranking of it, with cards added, not a list of one's own.
  const instead = rankInstead(publication);
  if (instead !== null) return { code: "RANK_INSTEAD", listId: instead };
  if (publication.kind === "ranking" && rankingRowsOver(publicationBaseline(original!, draft)!.items, draft.items, draft.tiers.length) === null) return { code: "INVALID", detail: "sourceIndex" };
  return { publication, ...lineage, ...(data === null ? {} : { sourceId: doc.id, version: currentVersion, sourceState: JSON.stringify(original) }) };
}

/** A read-only preflight, also for guests, before a client names the public action. */
async function classifyPublication(response: Response, identity: Identity, body: unknown): Promise<void> {
  const decision = decidePublish({ body, isAnonymous: false, listsAlreadyPublished: 0, uploaderUid: identity.uid });
  if (!decision.ok) return refuse(response, decision);
  const resolved = await resolvePublication(identity, body as Record<string, unknown>, decision.draft);
  if ("code" in resolved) return publicationRefused(response, resolved);
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({ ...resolved.publication, ...(resolved.version === undefined ? {} : { version: resolved.version }) });
}

/**
 * The reader's placing of somebody's cards, kept beside that list and
 * counted on it once. Their tier names travel too, so a ranking with other
 * words than the author's still reads. Publishing it again replaces it.
 */
async function rank(
  response: Response,
  identity: Identity,
  listId: string,
  draft: PublishDraft,
  version: number,
  boardUid?: string,
): Promise<void> {
  const db = getFirestore();
  const list = db.collection(PUBLISHED).doc(listId);
  const ranking = db.collection(RANKINGS).doc(`${listId}_${identity.uid}`);
  const face = await checkedFace(identity.uid, identity.picture, realOutsideTools(identity.uid));
  // The e2e has the account erased here, after its sign-in was checked, as another phone could.
  if (isDemoEmulator() && (await db.collection(E2E_ERASE_DURING_WRITE_MARKS).doc(identity.uid).get()).exists) await markErased(identity.uid);
  let firstRankingOf: string | null = null;
  let shownBefore: string[] = [];
  const outcome = await db.runTransaction(async (transaction) => {
    // An erasure that began since the sign-in was checked: nothing of this account is written now (QA Д1,
    // 03.12.2026: an unchanged copy published as a ranking just before DELETE /boards/account outlived it).
    if (await erasedWithin(transaction, identity.uid)) return "erased";
    const [source, existing] = await Promise.all([transaction.get(list), transaction.get(ranking)]);
    if (boardUid) {
      const board = await transaction.get(db.collection("accounts").doc(identity.uid).collection("boards").doc(boardUid));
      const known = boardLineage(board.data());
      if (known !== null && known !== listId) return "changed";
    }
    const data = source.data() as StoredList | undefined;
    if (!data || data.underReview === true || (data.updatedAt?.toMillis() ?? 0) !== version) return "changed";
    const baseline = publicationBaseline(sourceList(listId, data), draft);
    if (baseline === null) return "changed";
    const rows = rankingRowsOver(baseline.items, draft.items, draft.tiers.length);
    if (rows === null) return "invalid";
    // The list's own cards only: cards added earlier go, and their copies are retired after.
    shownBefore = addedCardUrls(existing.get("addedCards"));
    transaction.set(ranking, {
      listId,
      uid: identity.uid,
      authorName: publicNameOf(identity).name,
      authorNameMissing: publicNameOf(identity).missing,
      authorPhotoUrl: face,
      arrangement: arrangementFromRows(rows, data.items.length),
      rows: rowsToDocument(rows),
      sourceVersion: version,
      tierLabels: draft.tiers.map((tier) => tier.label),
      // Replacing a ranking keeps the likes it was given.
      likeCount: readLikeCount(existing.get("likeCount")),
      updatedAt: FieldValue.serverTimestamp(),
    });
    if (!existing.exists) {
      transaction.update(list, { rankingCount: FieldValue.increment(1) });
      firstRankingOf = data.authorUid;
    }
    return "saved";
  });
  if (outcome === "erased") {
    // The face this request may have copied after the erasure cleared the folder goes too.
    await dropFacesOfErased(identity.uid);
    response.status(401).json(ACCOUNT_ERASED_BODY);
    return;
  }
  if (outcome !== "saved") return publicationRefused(response, outcome === "changed" ? { code: "LIST_CHANGED" } : { code: "INVALID", detail: "sourceIndex" });
  // A first ranking of the list counts in its figures (src/listStats.ts, 17.12.2026).
  await countSafely(async () => {
    if (firstRankingOf !== null && (await countsForList(identity, firstRankingOf))) await countRanking(listId, identity.uid, dayOf(Date.now()));
  });
  // Retired, not deleted (B20, 03.12.2026): boards and Continue entries that copied the ranking may still
  // show them. The daily upkeep deletes each 30 days on, once nothing names it (CONTRACT.md, "Copies a list stops showing").
  if (shownBefore.length > 0) {
    const folderId = rankingFolderOf(ranking.id);
    await retireUnusedPublished(folderId, [], publishedNamesIn(folderId, shownBefore));
  }
  response.status(200).json({ id: listId, ranking: true });
}

/** Liking somebody's ranking: `/lists/{listId}/rankings/{uid}/like`. */
const LIKE_PATH = "like";

async function routeRankings(
  method: string,
  listId: string,
  rest: string[],
  query: Record<string, unknown>,
  body: unknown,
  response: Response,
  identity: Identity,
): Promise<void> {
  if (method === "GET" && rest.length === 0) {
    return await readRankings(response, identity, listId, singleParam(query.after), query.withAuthor === "1");
  }
  if (method === "PUT" && rest.length === 1 && rest[0] === "mine") {
    return await putMyRanking(response, identity, listId, body);
  }
  if (method === "DELETE" && rest.length === 1 && rest[0] === "mine") {
    return await deleteMyRanking(response, identity, listId);
  }
  if ((method === "PUT" || method === "DELETE") && rest.length === 2 && rest[1] === LIKE_PATH) {
    return await setLike(response, identity, listId, rest[0] ?? "", method === "PUT");
  }
  response.status(404).json({ error: "No such route", code: "NOT_FOUND" });
}

type RankingOutcome = { refused: "not_signed_in" | "banned" | "missing" | "own_list" } | { invalid: string } | { changed: true } | { erased: true } | { created: boolean };

function refuseRanking(response: Response, refused: Extract<RankingOutcome, { refused: string }>["refused"], ban: Ban | null): void {
  switch (refused) {
    case "not_signed_in":
      response.status(403).json({ error: "Sign in to rank", code: "NOT_SIGNED_IN" });
      return;
    case "banned":
      response.status(403).json({ error: "You cannot rank at the moment", ...noticeFor(ban as Ban) });
      return;
    case "missing":
      response.status(404).json({ error: "No such list", code: "NOT_FOUND" });
      return;
    case "own_list":
      response.status(409).json({ error: "That list is yours", code: "OWN_LIST" });
      return;
  }
}

function invalidRanking(response: Response, detail: string): void {
  response.status(400).json({ error: "That placing does not fit the list", code: "INVALID", detail });
}

/**
 * A reader putting their own placing of somebody's list in its rankings
 * sheet, or replacing it, with cards of their own added if they like. Their
 * pictures are copied first, into the ranking's own folder, as a published
 * list's are; then everything is judged again inside the transaction that
 * writes it, against the list as it is then, and the list's count goes up
 * once, for a ranking that was not there before. Copies the new ranking no
 * longer shows go after it is written.
 */
async function putMyRanking(response: Response, identity: Identity, listId: string, body: unknown): Promise<void> {
  const ban = identity.isAnonymous ? null : await readBan(identity);
  const caller = { uid: identity.uid, isAnonymous: identity.isAnonymous, banned: isBanned(ban, Date.now()) };
  const db = getFirestore();
  const list = readTakenFrom(listId) === null ? null : db.collection(PUBLISHED).doc(listId);
  const rankingId = rankingIdOf(listId, identity.uid);
  const ranking = db.collection(RANKINGS).doc(rankingId);
  // Judged once before the face and the pictures are fetched, so a refusal costs no fetch, and again in the transaction.
  const before = list === null ? null : await list.get();
  const seen = before?.exists ? (before.data() as StoredList) : null;
  const askedVersion = (body as { version?: unknown } | null)?.version;
  const added = addedCardsBody((body as { addedCards?: unknown } | null)?.addedCards);
  const addedCount = added.ok ? added.count : 0;
  const first = rankingPrecheck(
    caller,
    seen === null ? null : { authorUid: seen.authorUid, underReview: seen.underReview === true, itemCount: (seen.items ?? []).length },
    body,
    addedCount,
  );
  if ("refused" in first) return refuseRanking(response, first.refused, ban);
  if (!added.ok) return invalidRanking(response, "addedCards");
  if ("invalid" in first) return invalidRanking(response, first.invalid);
  if (askedVersion !== undefined && (!Number.isSafeInteger(askedVersion) || (askedVersion as number) < 0)) return publicationRefused(response, { code: "INVALID", detail: "version" });
  if (seen !== null && askedVersion !== undefined && askedVersion !== (seen.updatedAt?.toMillis() ?? 0)) return publicationRefused(response, { code: "LIST_CHANGED", version: seen.updatedAt?.toMillis() ?? 0 });

  // The added cards are read as a published list's cards are.
  let draft: PublishDraft | null = null;
  if (added.body !== null) {
    const decision = decidePublish({ body: added.body, isAnonymous: false, listsAlreadyPublished: 0, uploaderUid: identity.uid });
    if (!decision.ok) return invalidRanking(response, "addedCards");
    draft = decision.draft;
  }
  const folderId = rankingFolderOf(rankingId);
  const tools = realOutsideTools(identity.uid);
  const pictures: AddedPictures = draft === null
    ? { ok: true, cards: [], picturesFrom: [], saved: [] }
    : await addedPictures(identity, folderId, draft, (await ranking.get()).get("addedCards"), tools);
  if (!pictures.ok) {
    response.status(pictures.status).json(pictures.body);
    return;
  }
  const face = await checkedFace(identity.uid, identity.picture, tools);

  // The e2e has the account erased here, after its sign-in was checked, as another phone could.
  if (isDemoEmulator() && pictures.cards.some((card) => card.title.includes(E2E_ERASED_DURING_WRITE))) await markErased(identity.uid);
  let outcome: RankingOutcome = { changed: true };
  let shownBefore: string[] = [];
  await removeUnlessWritten(pictures.saved, (path) => tools.remove(path), async () => {
    outcome = await db.runTransaction(async (transaction): Promise<RankingOutcome> => {
      // An erasure that began since the sign-in was checked: nothing of this account is written now.
      if (await erasedWithin(transaction, identity.uid)) return { erased: true };
      const [source, existing] = list === null ? [null, null] : await Promise.all([transaction.get(list), transaction.get(ranking)]);
      const data = source?.exists ? (source.data() as StoredList) : null;
      const refused = rankingRefusal(caller, data === null ? null : { authorUid: data.authorUid, underReview: data.underReview === true });
      if (refused !== null || data === null || list === null) return { refused: refused ?? "missing" };
      if (askedVersion !== undefined && askedVersion !== (data.updatedAt?.toMillis() ?? 0)) return { changed: true };
      const read = readRankingBody(body, (data.items ?? []).length, addedCount);
      if (!read.ok) return { invalid: read.detail };
      const write = rankingWrite(existing?.exists === true);
      const stored = {
        listId,
        uid: identity.uid,
        authorName: publicNameOf(identity).name,
        authorNameMissing: publicNameOf(identity).missing,
        authorPhotoUrl: face,
        arrangement: read.arrangement,
        ...(read.rows === null ? {} : { rows: rowsToDocument(read.rows) }),
        tierLabels: read.tierLabels,
        sourceVersion: data.updatedAt?.toMillis() ?? 0,
        // Replacing a ranking keeps the likes it was given.
        likeCount: readLikeCount(existing?.get("likeCount")),
        ...(pictures.cards.length === 0 ? {} : {
          addedCards: pictures.cards,
          allRows: rowsToDocument(read.allRows ?? []),
          picturesFrom: pictures.picturesFrom,
        }),
        updatedAt: FieldValue.serverTimestamp(),
      };
      if (!snapshotFits(stored)) return { invalid: "addedCards" };
      shownBefore = addedCardUrls(existing?.get("addedCards"));
      transaction.set(ranking, stored);
      if (write.countChange > 0) transaction.update(list, { rankingCount: FieldValue.increment(write.countChange) });
      return { created: write.created };
    });
    return "created" in outcome ? outcome : null;
  });

  const result = outcome as RankingOutcome;
  if ("erased" in result) {
    await dropFacesOfErased(identity.uid);
    response.status(401).json(ACCOUNT_ERASED_BODY);
    return;
  }
  if ("refused" in result) return refuseRanking(response, result.refused, ban);
  if ("invalid" in result) return invalidRanking(response, result.invalid);
  if ("changed" in result) return publicationRefused(response, { code: "LIST_CHANGED" });
  // A first ranking of the list counts in its figures (src/listStats.ts, 17.12.2026); its author cannot rank it.
  await countSafely(async () => {
    if (result.created && (await countsForList(identity, seen?.authorUid))) await countRanking(listId, identity.uid, dayOf(Date.now()));
  });
  // The copies the earlier version showed and this one does not, retired; another attempt's files are not among them.
  await retireUnusedPublished(
    folderId,
    publishedNamesIn(folderId, pictures.cards.map((card) => card.imageUrl)),
    publishedNamesIn(folderId, shownBefore),
  );
  const fresh = await ranking.get();
  response.status(200).json({ ...toRanking(fresh.data() as StoredRanking, { mine: true, likedByMe: false }), created: result.created });
}

/**
 * The cards of their own a reader's shared link shows (src/sharedCards.ts): `PUT` keeps them, one set for a
 * person and a list, `DELETE` takes them away. Nothing else reads them here; the site's function does.
 */
async function routeSharedCards(method: string, listId: string, rest: string[], body: unknown, response: Response, identity: Identity): Promise<void> {
  if (rest.length === 1 && rest[0] === "mine" && readTakenFrom(listId) !== null) {
    if (method === "PUT") return await putSharedCards(response, identity, listId, body);
    if (method === "DELETE") {
      await removeSharedCards(listId, identity.uid, "withdrawn");
      return void response.status(204).send();
    }
  }
  response.status(404).json({ error: "No such route", code: "NOT_FOUND" });
}

function refuseSharedCards(response: Response, refused: SharedRefusal, ban: Ban | null): void {
  if (refused === "banned") return void response.status(403).json({ error: "You cannot share cards at the moment", ...noticeFor(ban as Ban) });
  if (refused === "not_signed_in") return void response.status(403).json({ error: "Sign in to share your own cards", code: "NOT_SIGNED_IN" });
  response.status(404).json({ error: "No such list", code: "NOT_FOUND" });
}

type SharedOutcome = "saved" | "again" | "erased" | "too_large" | SharedRefusal;

/** How often a write starts over when the set it began from was removed or replaced elsewhere meanwhile. */
const SHARED_CARDS_TRIES = 3;

/**
 * The cards read, checked and their pictures copied as a ranking's added cards are, then written in place of
 * the person's earlier ones for the list. The pictures are copied before the write, into the folder the
 * earlier set names; if that set is gone by then its files are too, so the whole is done again.
 */
async function putSharedCards(response: Response, identity: Identity, listId: string, body: unknown): Promise<void> {
  const db = getFirestore();
  const list = db.collection(PUBLISHED).doc(listId);
  const kept = db.collection(SHARED_CARDS).doc(sharedCardsId(listId, identity.uid));
  const [ban, before] = await Promise.all([identity.isAnonymous ? null : readBan(identity), list.get()]);
  const caller = { isAnonymous: identity.isAnonymous, banned: isBanned(ban, Date.now()) };
  const standing = (doc: FirebaseFirestore.DocumentSnapshot) => (doc.exists ? { underReview: doc.get("underReview") === true } : null);
  const first = sharedCardsRefusal(caller, standing(before));
  if (first !== null) return refuseSharedCards(response, first, ban);

  const sent = (body as { addedCards?: unknown } | null)?.addedCards;
  const keys = sharedKeys(sent);
  const added = addedCardsBody(sent);
  if (keys === null || !added.ok || added.body === null) return invalidRanking(response, "addedCards");
  const tools = realOutsideTools(identity.uid);

  for (let attempt = 0; attempt < SHARED_CARDS_TRIES; attempt++) {
    // Read again each time: copying writes the found credits and addresses into it.
    const decision = decidePublish({ body: added.body, isAnonymous: false, listsAlreadyPublished: 0, uploaderUid: identity.uid });
    if (!decision.ok) return invalidRanking(response, "addedCards");
    const earlier = await kept.get();
    const earlierFolder = sharedFolderOf(earlier.get("folder"));
    const folder = earlierFolder ?? newSharedFolder();
    const pictures = await addedPictures(identity, folder, decision.draft, earlierFolder === null ? undefined : earlier.get("addedCards"), tools);
    if (!pictures.ok) return void response.status(pictures.status).json(pictures.body);
    // The e2e has the account erased here, after its sign-in was checked, as another phone could.
    if (isDemoEmulator() && pictures.cards.some((card) => card.title.includes(E2E_ERASED_DURING_WRITE))) await markErased(identity.uid);

    const addedCards = pictures.cards.map((card, at) => ({ key: keys[at], ...card }));
    let shownBefore: string[] = [];
    let revision = 0;
    let outcome: SharedOutcome = "again";
    await removeUnlessWritten(pictures.saved, (path) => tools.remove(path), async () => {
      outcome = await db.runTransaction(async (transaction): Promise<SharedOutcome> => {
        // An erasure that began since the sign-in was checked: nothing of this account is written now.
        if (await erasedWithin(transaction, identity.uid)) return "erased";
        const [source, now] = await Promise.all([transaction.get(list), transaction.get(kept)]);
        const refused = sharedCardsRefusal(caller, standing(source));
        if (refused !== null) return refused;
        if (sharedFolderOf(now.get("folder")) !== earlierFolder) return "again";
        const revisionBefore = Number(now.get("revision") ?? 0);
        revision = (Number.isSafeInteger(revisionBefore) ? revisionBefore : 0) + 1;
        const stored = { uid: identity.uid, listId, folder, addedCards, picturesFrom: pictures.picturesFrom, revision, updatedAt: FieldValue.serverTimestamp() };
        if (!snapshotFits(stored)) return "too_large";
        shownBefore = addedCardUrls(now.get("addedCards"));
        transaction.set(kept, stored);
        return "saved";
      });
      return outcome === "saved" ? outcome : null;
    });

    const result = outcome as SharedOutcome;
    switch (result) {
      case "again":
        continue;
      case "erased":
        return void response.status(401).json(ACCOUNT_ERASED_BODY);
      case "too_large":
        return invalidRanking(response, "addedCards");
      case "saved":
        await retireUnusedPublished(folder, publishedNamesIn(folder, addedCards.map((card) => card.imageUrl)), publishedNamesIn(folder, shownBefore));
        return void response.status(200).json({ id: kept.id, revision, addedCards: sharedCardsWire(addedCards) });
      case "not_signed_in":
      case "banned":
      case "missing":
        return refuseSharedCards(response, result, ban);
    }
  }
  response.setHeader("Retry-After", "2");
  response.status(503).json({ error: "Saved from two places at once", code: "UNAVAILABLE" });
}

/** The picture addresses stored added cards show. */
function addedCardUrls(stored: unknown): string[] {
  return (Array.isArray(stored) ? stored : []).flatMap((card) => {
    const url = (card as { imageUrl?: unknown } | null)?.imageUrl;
    return typeof url === "string" ? [url] : [];
  });
}

type AddedCard = { title: string; imageUrl: string | null; credit?: string; attribution?: Record<string, unknown> };
type AddedPictures =
  | { ok: true; cards: AddedCard[]; picturesFrom: string[]; saved: string[] }
  | { ok: false; status: number; body: Record<string, unknown> };

/**
 * The added cards' pictures, copied into the ranking's own folder the way a
 * published list's are: each credited; a catalogue's copied where
 * `config/pictureCopies` says; a picture from another site, or one of the
 * reader's own, after SafeSearch; another list's copy copied again. Copies
 * the earlier version holds are kept rather than made again. A refusal
 * leaves nothing behind and says which added card it was.
 */
async function addedPictures(identity: Identity, folderId: string, draft: PublishDraft, previousCards: unknown, tools: ReturnType<typeof realOutsideTools>): Promise<AddedPictures> {
  const folder = `published/${folderId}/`;
  const nameSuffix = `_p_${randomUUID()}`;
  const previousPictures = { items: addedCardUrls(previousCards).map((imageUrl) => ({ imageUrl })), coverImageUrl: null, previewImages: [] };
  const outsideUrls = outsideAddressesIn(settle(draft, new Map()), folderId, tools.bucket);
  const committed = committedOutsideCopies(previousPictures, outsideUrls, folder, tools.bucket);
  // The reader's own photographs the earlier version shows are not looked at and copied again (26.12.2026).
  const wantedOwn = picturesWanted(draft);
  const committedOwn = committedOwnCopies(folderId, wantedOwn, addedCardUrls(previousCards), tools.bucket);

  const before = attributionsByPicture(previousCards);
  const cards: CardPicture[] = draft.items.map((item) => {
    // Only a picture of the person's own folder can say it came from another site.
    const { web, manual: _manual, ...sent } = item.sent ?? {};
    const told = { ...sent, ...(web && item.pictureId !== null ? { web } : {}) };
    // An editor's credit alone is not an attribution sent back.
    const sentBack = Object.keys(item.sent ?? {}).some((key) => key !== "manual");
    return {
      imageUrl: item.imageUrl,
      ...(item.credit ? { credit: item.credit } : {}),
      ...(sentBack ? { sent: told } : {}),
      ...(item.imageUrl !== null && before.has(storageMediaUrl(item.imageUrl)) ? { previous: before.get(storageMediaUrl(item.imageUrl)) } : {}),
    };
  });
  const files = commonsFilesOf(cards);
  const commons = files.length > 0 && !isDemoEmulator() ? await askCommonsFully(files) : { found: new Map() };
  const attributions = attributionsOf(cards, commons.found);
  draft.items.forEach((item, at) => {
    const attribution = attributions[at];
    if (attribution) item.attribution = attribution;
  });
  const catalogueUrls = copiesWanted(cards, attributions, await copySwitches());
  const catalogueCommitted = committedOutsideCopies(previousPictures, catalogueUrls, folder, tools.bucket);

  const [outside, catalogue] = await Promise.all([
    copyOutside(folder, outsideUrls, tools, { nameSuffix, committed }),
    copyCataloguePictures(folder, catalogueUrls, catalogueCopyTools(tools), { nameSuffix, committed: catalogueCommitted }),
  ]);
  const removeAll = (paths: readonly string[]) => Promise.all(paths.map((path) => tools.remove(path).catch(() => undefined)));
  if (!outside.ok) {
    await removeAll(catalogue.saved);
    if ("overDailyLimit" in outside) return { ok: false, status: 429, body: { error: "Too many pictures from other sites today", code: "WEB_PICTURES_DAILY_LIMIT" } };
    return { ok: false, status: 422, body: { error: "That picture cannot go in the feed", code: "PICTURE_REFUSED", because: outside.refused.because, addedIndex: draft.items.findIndex((item) => item.imageUrl === outside.refused.url) } };
  }

  const saved = [...outside.saved, ...catalogue.saved];
  const copies = { nameSuffix, onSaved: (path: string) => { saved.push(path); } };
  try {
    const outcomes = await copyForPublication(identity.uid, folderId, wantedOwn, undefined, { ...copies, committed: committedOwn, charge: (looks) => chargeVision(identity.uid, "pictures", looks) });
    const refused = refusedAmong(outcomes);
    if (refused.length > 0) {
      await removeAll(saved);
      const first = refused[0]!;
      return { ok: false, status: 422, body: { error: "That picture cannot go in the feed", code: "PICTURE_REFUSED", because: first.because, addedIndex: draft.items.findIndex((item) => item.pictureId === first.pictureId), refused } };
    }
    const addresses = new Map(outcomes.filter((one) => one.ok).map((one) => [one.id, (one as { address: string }).address]));
    const adopted = await adoptForeignCopies(folderId, settle(draft, addresses), copies);
    const shown = withCatalogueCopies(withCopies(adopted.list, outside.copies), catalogue.copies);
    const picturesFrom = await withTheirSources([...new Set([...adopted.picturesFrom, ...sourcesInNames(publishedNamesIn(folderId, shown.items.map((item) => item.imageUrl)))])]);
    return {
      ok: true,
      cards: shown.items.map((item) => ({
        title: item.title,
        imageUrl: item.imageUrl,
        ...(item.credit ? { credit: item.credit } : {}),
        ...(item.attribution ? { attribution: item.attribution as unknown as Record<string, unknown> } : {}),
      })),
      picturesFrom,
      saved,
    };
  } catch (error) {
    await removeAll(saved);
    throw error;
  }
}

/** A ranking as everybody reads it; `mine` and `likedByMe` are the reader's own. How many like it is nobody's to know. */
function toRanking(data: StoredRanking, viewer: { mine: boolean; likedByMe: boolean }) {
  const added = Array.isArray(data.addedCards) && data.addedCards.length > 0 ? data.addedCards : null;
  return {
    uid: data.uid,
    authorName: data.authorName,
    ...nameMissingField(data.authorNameMissing === true),
    authorPhotoUrl: data.authorPhotoUrl ?? null,
    arrangement: data.arrangement ?? [],
    rows: rowsFromDocument(data.rows),
    tierLabels: data.tierLabels ?? [],
    updatedAtMs: data.updatedAt?.toMillis() ?? 0,
    mine: viewer.mine,
    isAuthor: false,
    likedByMe: viewer.likedByMe,
    ...(added === null ? {} : {
      addedCards: added.map((card) => ({
        title: typeof card.title === "string" ? card.title : "",
        imageUrl: typeof card.imageUrl === "string" ? card.imageUrl : null,
        ...(card.attribution ? { attribution: card.attribution } : {}),
        ...(typeof card.credit === "string" ? { credit: card.credit } : {}),
      })),
      allRows: rowsFromDocument(data.allRows),
    }),
  };
}

/**
 * The people who ranked a list: with `withAuthor`, the author's own placing
 * first; then the most liked first, the newest first among equals, the
 * reader's own in its place. The order is worked out here, from three small
 * fields of each ranking, and the page's rankings are read after; the
 * website's visitors' rankings, which have no account behind them, are left
 * out before anything is counted, so nothing about them reaches a cursor.
 */
/** Where a ranking stands in the sheet's order. */
function rankingKeyOf(doc: FirebaseFirestore.DocumentSnapshot): RankingKey {
  const at = doc.get("updatedAt") as Timestamp | undefined;
  return { id: doc.id, likeCount: readLikeCount(doc.get("likeCount")), seconds: at?.seconds ?? 0, nanoseconds: at?.nanoseconds ?? 0 };
}

/**
 * One page of a list's rankings in the sheet's order (`compareRankings`: the most liked, the newest, the id),
 * after [cursor], and the place of its last one when there are more. Firestore orders them by the index on
 * listId, likeCount, updatedAt and the id, so a page costs its own 30 documents and one more to know there are
 * more, however many rankings the list has (Codex audit PX13, 03.12.2026; before, every page read up to 2000).
 * The website's account-less rankings carry no `likeCount` and so are not in this order at all. Until the
 * index is built (`FAILED_PRECONDITION`), the old way: the newest [MAX_RANKINGS_ORDERED] put in order here.
 */
async function rankingsPageOf(listId: string, cursor: RankingKey | null): Promise<{ page: FirebaseFirestore.DocumentSnapshot[]; next: RankingKey | null }> {
  const db = getFirestore();
  const collection = db.collection(RANKINGS);
  const ordered = collection.where("listId", "==", listId).orderBy("likeCount", "desc").orderBy("updatedAt", "desc").orderBy(FieldPath.documentId(), "asc");
  const from = cursor === null ? ordered : ordered.startAfter(cursor.likeCount, new Timestamp(cursor.seconds, cursor.nanoseconds), cursor.id);
  try {
    const read = await from.limit(RANKINGS_PAGE_SIZE + 1).get();
    const page = read.docs.slice(0, RANKINGS_PAGE_SIZE);
    const last = page[page.length - 1];
    return { page: page.filter((doc) => isOwnedRanking(doc.data())), next: read.size > RANKINGS_PAGE_SIZE && last !== undefined ? rankingKeyOf(last) : null };
  } catch (error) {
    if ((error as { code?: unknown }).code !== 9) throw error;
    console.warn("Rankings index not ready, ordering in memory", listId);
  }
  const placed = await collection.where("listId", "==", listId).orderBy("updatedAt", "desc").select("uid", "likeCount", "updatedAt").limit(MAX_RANKINGS_ORDERED).get();
  const keys = placed.docs.filter((doc) => isOwnedRanking(doc.data())).map(rankingKeyOf);
  const { page, next } = rankingsPage(keys, cursor, RANKINGS_PAGE_SIZE);
  const docs = page.length === 0 ? [] : await db.getAll(...page.map((key) => collection.doc(key.id)));
  return { page: docs.filter((doc) => doc.exists && isOwnedRanking(doc.data() ?? {})), next };
}

export async function readRankings(response: Response, identity: Identity, listId: string, after: string | null, withAuthor: boolean): Promise<void> {
  const db = getFirestore();
  const cursor = after === null ? null : readLikeCursor(after);
  if (after !== null && cursor === null) {
    response.status(409).json({ error: "That page is gone", code: "CURSOR_GONE" });
    return;
  }
  // The list is read for every page, first or next, with its author or
  // without: a hidden list's rankings are as hidden as the list is when it is
  // opened (`readOne`), and a list that is gone has none (B03, 03.12.2026).
  // Both reads go together; nothing of the rankings is sent before the list is known.
  const known = readTakenFrom(listId) !== null;
  const [doc, found] = await Promise.all([
    known ? db.collection(PUBLISHED).doc(listId).get() : Promise.resolve(null),
    known ? rankingsPageOf(listId, cursor) : Promise.resolve({ page: [], next: null }),
  ]);
  const data = doc?.exists ? (doc.data() as StoredList) : null;
  const own = data !== null && !identity.isAnonymous && identity.uid === data.authorUid;
  if (data === null || (data.underReview === true && !own && !(await isModeratorNow(identity)))) {
    response.setHeader("Cache-Control", "no-store");
    response.status(404).json({ error: "No such list", code: "NOT_FOUND" });
    return;
  }
  const author = withAuthor && after === null ? authorRanking(data, data.updatedAt?.toMillis() ?? 0, identity) : null;
  const { page, next } = found;
  const likes = page.length === 0 || identity.isAnonymous ? [] : await db.getAll(...page.map((ranking) => db.collection(RANKING_LIKES).doc(likeId(identity.uid, ranking.id))));
  const liked = new Set(page.filter((_, at) => likes[at]?.exists === true).map((ranking) => ranking.id));
  const rankings = page.map((doc) => {
    const data = doc.data() as StoredRanking;
    return toRanking(data, { mine: !identity.isAnonymous && data.uid === identity.uid, likedByMe: liked.has(doc.id) });
  });
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({
    rankings: author === null ? rankings : [author, ...rankings],
    nextCursor: next === null ? null : likeCursor(next),
  });
}

type LikeOutcome = { refused: LikeRefusal } | { retryAt: number } | { likedByMe: boolean };

/**
 * A like of somebody's ranking given or taken back, with the ranking's count
 * in the same transaction, so the count is the number of likes there are.
 * One per account and ranking: asking again for what is already so changes
 * nothing and costs nothing of the hour's allowance.
 */
async function setLike(response: Response, identity: Identity, listId: string, ownerUid: string, liked: boolean): Promise<void> {
  const ban = identity.isAnonymous ? null : await readBan(identity);
  const caller = { uid: identity.uid, isAnonymous: identity.isAnonymous, banned: isBanned(ban, Date.now()) };
  const db = getFirestore();
  const rankingId = rankingIdOf(listId, ownerUid);
  const known = readTakenFrom(listId) !== null && isUid(ownerUid);
  const early = likeRefusal(caller, { uid: ownerUid, list: null, rankingExists: false });
  const outcome: LikeOutcome = caller.isAnonymous || caller.banned || !known
    ? { refused: early ?? "missing" }
    : await db.runTransaction(async (transaction): Promise<LikeOutcome> => {
        const rankingRef = db.collection(RANKINGS).doc(rankingId);
        const likeRef = db.collection(RANKING_LIKES).doc(likeId(identity.uid, rankingId));
        const quotaRef = db.collection(LIKE_QUOTA).doc(identity.uid);
        const [list, ranking, like, quota] = await Promise.all([
          transaction.get(db.collection(PUBLISHED).doc(listId)), transaction.get(rankingRef), transaction.get(likeRef), transaction.get(quotaRef),
        ]);
        const listData = list.exists ? (list.data() as StoredList) : null;
        const refused = likeRefusal(caller, {
          uid: ownerUid,
          list: listData === null ? null : { authorUid: listData.authorUid, underReview: listData.underReview === true },
          rankingExists: ranking.exists && isOwnedRanking(ranking.data() ?? {}),
        });
        if (refused !== null) return { refused };
        if (like.exists === liked) return { likedByMe: liked };
        const allowance = likeQuota(readLikeEvents(quota.get("events")), Date.now());
        if (!allowance.allowed) return { retryAt: allowance.retryAt };
        transaction.set(quotaRef, { events: allowance.events });
        const count = readLikeCount(ranking.get("likeCount"));
        if (liked) {
          transaction.set(likeRef, { rankingId, listId, uid: identity.uid, rankedBy: ownerUid, at: FieldValue.serverTimestamp() });
          transaction.update(rankingRef, { likeCount: count + 1 });
        } else {
          transaction.delete(likeRef);
          transaction.update(rankingRef, { likeCount: Math.max(0, count - 1) });
        }
        return { likedByMe: liked };
      });

  response.setHeader("Cache-Control", "no-store");
  if ("likedByMe" in outcome) {
    response.status(200).json({ likedByMe: outcome.likedByMe });
    return;
  }
  if ("retryAt" in outcome) {
    response.setHeader("Retry-After", String(Math.max(1, Math.ceil((outcome.retryAt - Date.now()) / 1000))));
    response.status(429).json({ error: "Too many likes this hour", code: "LIKE_LIMIT", retryAt: outcome.retryAt });
    return;
  }
  switch (outcome.refused) {
    case "not_signed_in":
      response.status(403).json({ error: "Sign in to like", code: "NOT_SIGNED_IN" });
      return;
    case "banned":
      response.status(403).json({ error: "You cannot like at the moment", ...noticeFor(ban as Ban) });
      return;
    case "missing":
      response.status(404).json({ error: "No such ranking", code: "NOT_FOUND" });
      return;
    case "own":
    case "author":
      response.status(409).json({ error: "That one cannot be liked", code: "CANNOT_LIKE", detail: outcome.refused });
      return;
  }
}

/** Withdrawing one's ranking: the ranking, then the likes it was given and the copies of its added cards' pictures. */
async function deleteMyRanking(response: Response, identity: Identity, listId: string): Promise<void> {
  await removeRanking(listId, identity.uid);
  response.status(204).send();
}

/** [uid]'s ranking of [listId] withdrawn, by its reader or by staff after reports; again, it finishes what is left. */
async function removeRanking(listId: string, uid: string): Promise<void> {
  const db = getFirestore();
  const list = db.collection(PUBLISHED).doc(listId);
  const rankingId = rankingIdOf(listId, uid);
  const ranking = db.collection(RANKINGS).doc(rankingId);
  await db.runTransaction(async (transaction) => {
    const [source, existing] = await Promise.all([transaction.get(list), transaction.get(ranking)]);
    if (!existing.exists) {
      return;
    }
    transaction.delete(ranking);
    if (source.exists) {
      const count = (source.data() as StoredList).rankingCount ?? 0;
      transaction.update(list, { rankingCount: Math.max(0, count - 1) });
    }
  });
  // Asked again after a withdrawal cut short, this finishes it.
  await discardRankingRemains(rankingId);
}

/**
 * `POST /lists/report` `{target, reason, note?}` (since 03.12.2026, Codex audit PX11): a list, as
 * `POST /lists/{id}/report`, or a ranking, an author or a face (src/subjectReports.ts). Since 26.12.2026
 * also `{kind: "link", code}`: the cards of their own a shared link shows; whose link it is is not told.
 */
export async function reportAnything(response: Response, identity: Identity, body: unknown): Promise<void> {
  const raw = (body as { target?: { kind?: unknown; code?: unknown } | null } | null)?.target;
  const link = raw?.kind === "link" ? await ownerOfLink(raw.code) : null;
  if (raw?.kind === "link" && link === null) return void response.status(404).json({ error: "Nothing to report there", code: "NOT_FOUND" });
  const target = link !== null ? ({ kind: "ranking", listId: link.listId, uid: link.uid } as const) : readTarget(raw);
  if (target === null) return void response.status(400).json({ error: "What is reported?", code: "INVALID", detail: "target" });
  if (target.kind === "list") return report(response, identity, target.listId, body);
  return fileSubjectReport(response, identity, target, body, {
    roleOf: () => roleOf(identity),
    refusedAsStaffTarget: (role, uid) => refusedAsStaffTarget(response, role, uid),
    weighs: () => weighsNow(identity),
    dailyLimit: identity.isAnonymous ? GUEST_REPORTS_PER_DAY : REPORTS_PER_DAY,
  }, Date.now(), link?.code ?? null);
}

function settlingTools(response: Response, identity: Identity) {
  return {
    roleOf: () => roleOf(identity),
    refusedAsStaffTarget: (role: Role, uid: string) => refusedAsStaffTarget(response, role, uid),
    removeRanking: async (listId: string, uid: string) => {
      await removeRanking(listId, uid);
      await removeSharedCards(listId, uid, "takedown");
    },
    takeDownFace,
  };
}

function refuseTopicRequest(response: Response, reason: "both" | "bad_name" | "bad_id"): void {
  switch (reason) {
    case "both":
      response.status(400).json({ error: "Pick a topic, name a new one, or ask for none", code: "INVALID" });
      return;
    case "bad_name":
      response.status(400).json({ error: "A topic name is one to forty characters", code: "INVALID" });
      return;
    case "bad_id":
      response.status(400).json({ error: "Which topic?", code: "INVALID" });
      return;
  }
}

function refuseAttachment(response: Response, reason: "bad_id" | "not_available" | "too_many_pending"): void {
  switch (reason) {
    case "bad_id":
      response.status(400).json({ error: "No such topic", code: "INVALID" });
      return;
    case "not_available":
      response.status(400).json({ error: "That topic is not open to you", code: "TOPIC_UNAVAILABLE" });
      return;
    case "too_many_pending":
      response.status(409).json({ error: "Three of your topics are still waiting", code: "TOO_MANY_PENDING_TOPICS" });
      return;
  }
}

/** What the deciding needs to know about the section a publication asked for, and the one it points at. */
async function resolveSectionChoice(identity: Identity, asked: string, keeping: string | null): Promise<SectionChoice> {
  const first = await readSectionsById([asked]);
  const section = first.get(asked);
  const filed = section?.status === "pending" || section?.status === "declined";
  const next = filed ? section.fileUnder : section?.status === "merged" ? section.mergedInto : null;
  const known = next ? new Map([...first, ...(await readSectionsById([next]))]) : first;
  return decideSectionChoice(asked, known, identity.uid, keeping);
}

/**
 * The approved topic an id ends up at, following merges, or null when it is
 * rejected, gone or merged further than anybody should have to follow.
 */
async function liveTopic(topicId: string): Promise<KnownTopic | null> {
  const topics = getFirestore().collection(TOPICS);
  let id = topicId;
  const seen = new Set<string>();
  for (let hop = 0; hop < MAX_TOPIC_HOPS && !seen.has(id); hop++) {
    seen.add(id);
    const snapshot = await topics.doc(id).get();
    const stored = snapshot.exists ? (snapshot.data() as StoredTopic) : null;
    const step = topicHop(stored === null ? null : { status: stored.status, section: stored.section ?? null, mergedInto: stored.mergedInto });
    if ("live" in step) return knownTopic(id, stored as StoredTopic);
    if ("gone" in step) return null;
    id = step.next;
  }
  return null;
}

/** What the deciding needs to know about the topic a publication asked for. */
async function resolveAttachment(identity: Identity, request: TopicRequest, chosen: string): Promise<Attachment> {
  if (request.kind === "none" || request.kind === "clear") {
    return { kind: "none" };
  }
  const topics = getFirestore().collection(TOPICS);
  const base = { request, chosenCategory: chosen, callerUid: identity.uid };
  if (request.kind === "existing") {
    const snapshot = await topics.doc(request.topicId).get();
    const named = snapshot.exists ? knownTopic(snapshot.id, snapshot.data() as StoredTopic) : null;
    // A board still names the topic its list was merged out of; it means where that went.
    const byId = named?.status === "merged" ? await liveTopic(request.topicId) : named;
    return decideAttachment({ ...base, byId, approvedByName: null, ownPendingByName: null, pendingCount: 0 });
  }
  const [approved, ownPending, pending] = await Promise.all([
    topics.where("nameLower", "==", request.nameLower).where("status", "==", "approved").limit(1).get(),
    topics
      .where("nameLower", "==", request.nameLower)
      .where("status", "==", "pending")
      .where("createdBy", "==", identity.uid)
      .limit(1)
      .get(),
    topics.where("createdBy", "==", identity.uid).where("status", "==", "pending").count().get(),
  ]);
  const first = (snapshot: FirebaseFirestore.QuerySnapshot): KnownTopic | null =>
    snapshot.empty ? null : knownTopic(snapshot.docs[0].id, snapshot.docs[0].data() as StoredTopic);
  return decideAttachment({
    ...base,
    byId: null,
    approvedByName: first(approved),
    ownPendingByName: first(ownPending),
    pendingCount: pending.data().count,
  });
}

/**
 * A name and a face belong to a person, not to a snapshot. Changing either
 * would otherwise leave every list they had already published showing whoever
 * they used to be.
 */
export async function refreshAuthor(response: Response, identity: Identity): Promise<void> {
  if (identity.isAnonymous) {
    response.status(403).json({ error: "Sign in first", code: "NOT_SIGNED_IN" });
    return;
  }

  const db = getFirestore();
  const mine = await db.collection(PUBLISHED).where("authorUid", "==", identity.uid).get();
  if (mine.empty) {
    response.status(200).json({ updated: 0 });
    return;
  }

  const face = await checkedFace(identity.uid, identity.picture, realOutsideTools(identity.uid));
  // A waiting Update's copy of the byline too, so approving it later does not bring the old one back
  // (Codex audit PX15, B12, 03.12.2026). Its anonymity is the author's choice in that Update and stays.
  const waiting = await db.collection(PENDING_UPDATES).where("authorUid", "==", identity.uid).get();
  const batch = db.batch();
  for (const doc of mine.docs) {
    batch.update(doc.ref, {
      authorName: publicNameOf(identity).name,
      authorNameMissing: publicNameOf(identity).missing,
      authorPhotoUrl: face,
    });
  }
  for (const doc of waiting.docs) {
    batch.update(doc.ref, { "list.authorName": publicNameOf(identity).name, "list.authorNameMissing": publicNameOf(identity).missing, "list.authorPhotoUrl": face });
  }
  await batch.commit();
  response.status(200).json({ updated: mine.size });
}

/** New reports a day: a guest's weigh nothing yet still fill the queue; a signed-in person rarely files more than a few. */
export const GUEST_REPORTS_PER_DAY = 10;
export const REPORTS_PER_DAY = 50;

/**
 * A complaint, kept for a person to read. Nothing is taken down automatically:
 * there is one pair of eyes behind this and the app says so rather than
 * implying a moderation team.
 */
async function report(
  response: Response,
  identity: Identity,
  listId: string,
  body: unknown,
): Promise<void> {
  const source = (body ?? {}) as Record<string, unknown>;
  const reason = REPORT_REASONS.find((known) => known === source.reason);
  if (!reason) {
    response.status(400).json({ error: "Pick a reason", code: "INVALID" });
    return;
  }

  const db = getFirestore();
  const list = await db.collection(PUBLISHED).doc(listId).get();
  if (!list.exists) {
    // Already gone is the outcome they wanted; saying so beats an error.
    response.status(204).send();
    return;
  }
  const stored = list.data() as StoredList;
  const reporterRole = identity.isAnonymous ? null : await roleOf(identity);
  if (reporterRole !== null && await refusedAsStaffTarget(response, reporterRole, stored.authorUid)) return;

  // One report per person per list: a second is the same complaint, not a
  // stronger one, and is not counted again. New ones are counted per day, so
  // nobody buries the queue under complaints (QA, 19.11.2026).
  const reportRef = db.collection(REPORTS).doc(`${listId}_${identity.uid}`);
  if (!(await reportRef.get()).exists) {
    const limit = identity.isAnonymous ? GUEST_REPORTS_PER_DAY : REPORTS_PER_DAY;
    if (!(await countToday("reportUsage", identity.uid, "reports", 1, limit))) {
      const retryAt = nextDayMs(Date.now());
      response.setHeader("Retry-After", String(Math.max(1, Math.ceil((retryAt - Date.now()) / 1000))));
      response.status(429).json({ error: "Too many reports today", code: "REPORT_DAILY_LIMIT", retryAt });
      return;
    }
  }
  const anonymous = isAnonymous(stored);
  const weighs = await weighsNow(identity);
  await reportRef.set({
    listId,
    listTitle: stored.title,
    authorUid: anonymous ? "" : stored.authorUid,
    authorName: anonymous ? "" : stored.authorName,
    anonymous,
    reporterUid: identity.uid,
    weighs,
    reason,
    note: typeof source.note === "string" ? source.note.trim().slice(0, MAX_NOTE_LENGTH) : null,
    createdAt: FieldValue.serverTimestamp(),
  });
  noteCommunityReview("report", listId);

  // Read back rather than counted up: reports are one per person, and a second
  // one from the same person replaced the first rather than adding to it.
  const filed = await db.collection(REPORTS).where("listId", "==", listId).get();
  // The classifier's notes filed before they said `weighs` count for nothing either.
  const reasons = filed.docs
    .filter((doc) => doc.get("weighs") !== false && doc.get("reporterUid") !== WATCHER)
    .map((doc) => doc.data().reason as typeof reason);
  // Decided again on the list as it is then (src/lateModeration.ts): never a list withdrawn meanwhile
  // brought back, nor one its author corrected since the report was read hidden for the old words.
  if (weighs && decideHide({ reasons, reviewed: stored.reviewed === true })) {
    await hideAfterReports(listId, revisionOf(stored), reasons);
  }

  response.status(204).send();
}

/** The ban on somebody, or nothing at all. Expiry is judged where it is read. */
async function withTheirSources(listIds: string[]): Promise<string[]> {
  if (listIds.length === 0) return [];
  const sources = await getFirestore().getAll(...listIds.map((id) => getFirestore().collection(PUBLISHED).doc(id)));
  const inherited = sources.flatMap((doc) => (doc.get("picturesFrom") as string[] | undefined) ?? []);
  return [...new Set([...listIds, ...inherited])];
}

async function discardCopiesOf(listId: string): Promise<string[]> {
  const [copies, ranked, shared, waiting] = await Promise.all([
    getFirestore().collection(PUBLISHED).where("picturesFrom", "array-contains", listId).get(),
    // The cards readers added to their rankings and shared links hold copies too (26.12.2026).
    getFirestore().collection(RANKINGS).where("picturesFrom", "array-contains", listId).select().get(),
    getFirestore().collection(SHARED_CARDS).where("picturesFrom", "array-contains", listId).select("folder").get(),
    // Updates waiting for staff hold copies in their list's folder too (src/updateReview.ts).
    getFirestore().collection(PENDING_UPDATES).where("list.picturesFrom", "array-contains", listId).get(),
  ]);
  const folders = [
    ...[...copies.docs, ...waiting.docs].map((copy) => copy.id),
    ...ranked.docs.map((copy) => rankingFolderOf(copy.id)),
    ...shared.docs.flatMap((copy) => sharedFolderOf(copy.get("folder")) ?? []),
  ];
  return discardCopiesIn([...new Set(folders)], listId);
}

async function unpublish(response: Response, identity: Identity, id: string, byline: Byline = bylineOf(identity)): Promise<void> {
  const doc = getFirestore().collection(PUBLISHED).doc(id);
  const existing = await doc.get();
  if (!existing.exists) {
    // Gone already: a withdrawal of theirs that stopped halfway is finished now (src/unpublishing.ts).
    await finishOwnUnpublishing(id, byline.uid, realUnpublishingTools());
    response.status(204).send();
    return;
  }
  const stored = existing.data() as StoredList;
  if (stored.authorUid !== byline.uid) {
    response.status(403).json({ error: "Not yours", code: "NOT_YOURS" });
    return;
  }
  const batch = getFirestore().batch();
  batch.delete(doc);
  // What follows the list's removal, kept until it is all done.
  batch.set(unpublishingOf(id), unpublishingRecord(id, stored.authorUid, Date.now()));
  // An Update of it waiting for staff goes with it.
  batch.delete(getFirestore().collection(PENDING_UPDATES).doc(id));
  // Withdrawing is the author's right; coming back as a new list out of sight of the queue is not,
  // whichever board it comes from: a board is one copy away from another.
  if (stored.underReview === true) {
    batch.set(getFirestore().collection(PUBLISH_HOLDS).doc(stored.authorUid), {
      listId: id,
      listTitle: stored.title,
      authorUid: stored.authorUid,
      untilMs: Date.now() + HOLD_MS,
      createdAt: FieldValue.serverTimestamp(),
    });
    // So the website can tell this from a takedown: either way the list is gone while it was hidden.
    if (byline.speaker === null) {
      auditInBatch(batch, auditEntry(stored.authorUid, "author", "list.withdrawn_hidden", `${PUBLISHED}/${id}`, { underReview: true }, null));
    }
  }
  if (byline.speaker !== null) {
    auditInBatch(batch, auditEntry(identity.uid, byline.speaker, "list.editorial_unpublish", `${PUBLISHED}/${id}`, { title: stored.title }, null));
  }
  if (stored.topicId) {
    batch.update(getFirestore().collection(TOPICS).doc(stored.topicId), { listCount: FieldValue.increment(-1) });
  }
  await batch.commit();
  // Its own pictures go, and a note for the site's CDN stays, cleared within the hour (src/webCdnPurge.ts);
  // copies other lists made of them stay theirs. Stopped halfway, it is finished later (src/unpublishing.ts).
  await finishUnpublishing(id, realUnpublishingTools());
  response.status(204).send();
}

/**
 * Puts a board the classifier was unsure about in front of the person who
 * reads the queue, filed as a report under a reporter id nobody can hold so
 * it is settled by the same two buttons. Never blocks the publication: the
 * classifier cannot tell a film list about sex scenes from pornography.
 */
async function noteWordingConcern(
  listId: string,
  judged: number,
  listTitle: string,
  identity: Identity,
  names: WordingConcern,
  anonymous: boolean,
  /** What the same check says of the cards' own texts (src/listNotes.ts), or that it could not say. */
  texts: TextsWhy | null = null,
): Promise<LateMark | "none"> {
  const ofTexts = texts?.sexual == null ? "none" : decideWordingConcern({ sexual: texts.sexual, derogatory: 0, profanity: 0 });
  const concern: WordingConcern = names === "hide" || ofTexts === "hide" ? "hide" : names !== "none" || texts !== null ? "queue" : "none";
  if (concern === "none") return "none";

  // Only on the revision whose words were judged, while it is there (src/lateModeration.ts).
  const outcome = await fileWordingConcernOn(listId, judged, `${listId}_${WATCHER}`, {
    listId,
    listTitle,
    authorUid: anonymous ? "" : identity.uid,
    authorName: anonymous ? "" : identity.name ?? "Anonymous",
    anonymous,
    reporterUid: WATCHER,
    // Its own "hide" is the only thing it takes out of the feed.
    weighs: false,
    reason: names === "none" && ofTexts === "none" ? "other" : "sexual",
    note: ofTexts !== "none" ? "Card texts" : texts !== null ? "Card texts were not checked" : null,
    createdAt: FieldValue.serverTimestamp(),
  }, concern === "hide");
  if (outcome === "filed" || outcome === "hidden") noteCommunityReview("wording", listId);
  return outcome;
}

/**
 * The reporter id the classifier files under. Not a uid anybody can be issued,
 * so it can never collide with a person, and one per list like everybody else
 * -- republishing replaces its report rather than stacking a second one.
 */
const WATCHER = "__wording__";

/** Files the list a hidden one was withdrawn and published again as, so the queue still shows it. */
async function noteHeld(listId: string, listTitle: string, identity: Identity, anonymous: boolean, withdrawn: string | undefined): Promise<void> {
  const db = getFirestore();
  await db.collection(REPORTS).doc(`${listId}_${HELD}`).set({
    listId,
    listTitle,
    authorUid: anonymous ? "" : identity.uid,
    authorName: anonymous ? "" : identity.name ?? "Anonymous",
    anonymous,
    reporterUid: HELD,
    weighs: false,
    reason: "other",
    note: `Its author withdrew "${withdrawn ?? "a list"}" while reports hid it, then published this. Decide on that one to lift the hold.`,
    createdAt: FieldValue.serverTimestamp(),
  });
}

const HELD = "__held__";
const PUBLISH_HOLDS = "publishHolds";
/** Every new list of the author is held until staff decide, or this long: a hold nobody reads must end. */
const HOLD_MS = 14 * 24 * 60 * 60 * 1000;


/**
 * Everything under lists/topics: the approved ones to pick from, somebody's
 * own, the queue, one topic, following it, and the moderator's four words.
 */
async function routeTopics(
  method: string,
  rest: string[],
  query: Record<string, unknown>,
  body: unknown,
  response: Response,
  identity: Identity,
): Promise<void> {
  const [first = "", second = ""] = rest;
  if (method === "GET") {
    if (first === "") {
      return await readTopics(response, identity, {
        prefix: searchTerm(query.q),
        section: categoryFilter(query.section),
        limit: topicsPageSize(query.limit),
        after: readCursor(singleParam(query.cursor)),
      });
    }
    if (first === "mine") return await readMyTopics(response, identity);
    if (first === "pending") return await readPendingTopics(response, identity);
    if (second === "") return await readTopic(response, identity, first);
  }
  if (method === "POST" && first === "") {
    return await createTopic(response, identity, body);
  }
  if (method === "POST" && first !== "") {
    if (second === "follow") return await followTopic(response, identity, first);
    // Renaming is an edit like any other, and goes through the same checks.
    if (second === "rename") return await editTopic(response, identity, first, { name: (body as { name?: unknown } | null)?.name });
    const action = TOPIC_ACTIONS.find((known) => known === second);
    if (action) return await settleTopic(response, identity, first, action, body);
  }
  if (method === "PATCH" && first !== "" && second === "") {
    return await editTopic(response, identity, first, body);
  }
  if (method === "DELETE" && first !== "") {
    if (second === "follow") return await unfollowTopic(response, identity, first);
    if (second === "") return await deleteTopic(response, identity, first);
  }
  response.status(404).json({ error: "No such route", code: "NOT_FOUND" });
}

interface TopicFilters {
  prefix: string | null;
  section: string | null;
  limit: number;
  /** Where the biggest-first pages resume; a search answers one page and none after it. */
  after: Cursor | null;
}

/** How many topics a search reads at most, in growing windows, before it answers with what it found. */
export const TOPIC_SEARCH_WINDOWS = [100, 400] as const;

/**
 * Approved topics with every typed word, the most followed first (Codex audit PX18, B17,
 * 03.12.2026): Firestore gives the approved ones with the first word already in that order (an index on
 * searchKeys, status, followerCount), so the best match is never left past a window of other topics; the
 * window grows only while the other words leave the page short. Before the index is built
 * (`FAILED_PRECONDITION`), the old way over a window three pages long.
 */
export async function searchTopics(search: NonNullable<ReturnType<typeof searchQueryOf>>, limit: number): Promise<FirebaseFirestore.QueryDocumentSnapshot[]> {
  const topics = getFirestore().collection(TOPICS);
  const matching = (docs: FirebaseFirestore.QueryDocumentSnapshot[]) => docs.filter((doc) => doc.get("status") === "approved" && matchesSearch(doc.get("searchKeys"), search));
  const ordered = topics.where("searchKeys", "array-contains", search.key).where("status", "==", "approved").orderBy("followerCount", "desc");
  try {
    for (const window of [limit * 3, ...TOPIC_SEARCH_WINDOWS.filter((size) => size > limit * 3)]) {
      const read = await ordered.limit(window).get();
      const found = matching(read.docs);
      if (found.length >= limit || read.size < window || window === TOPIC_SEARCH_WINDOWS[TOPIC_SEARCH_WINDOWS.length - 1]) return found.slice(0, limit);
    }
  } catch (error) {
    if ((error as { code?: unknown }).code !== 9) throw error;
    console.warn("Topic search index not ready, searching the old way");
  }
  const found = (await topics.where("searchKeys", "array-contains", search.key).limit(limit * 3).get()).docs;
  return matching(found).sort((left, right) => Number(right.get("followerCount") ?? 0) - Number(left.get("followerCount") ?? 0)).slice(0, limit);
}

/**
 * Approved topics: the ones with every typed word in their names, in any of
 * the app's languages, the most followed first; or the biggest, within a
 * section if asked.
 */
async function readTopics(response: Response, identity: Identity, filters: TopicFilters): Promise<void> {
  const topics = getFirestore().collection(TOPICS);
  const search = searchQueryOf(filters.prefix);
  let docs: FirebaseFirestore.QueryDocumentSnapshot[];
  let followed: string[];
  let next: string | null = null;
  if (filters.prefix !== null) {
    docs = search === null ? [] : await searchTopics(search, filters.limit);
    followed = await followedTopicIds(identity.uid);
  } else {
    let query: FirebaseFirestore.Query = topics.where("status", "==", "approved");
    if (filters.section) {
      query = query.where("section", "==", filters.section);
    }
    query = query.orderBy("listCount", "desc").orderBy(FieldPath.documentId(), "desc");
    if (filters.after) {
      query = query.startAfter(filters.after.value, filters.after.id);
    }
    const [snapshot, mineFollowed] = await Promise.all([query.limit(filters.limit).get(), followedTopicIds(identity.uid)]);
    docs = snapshot.docs;
    followed = mineFollowed;
    next = topicsCursor(docs.map((doc) => ({ id: doc.id, listCount: Number(doc.get("listCount") ?? 0) })), filters.limit);
  }

  const mine = new Set(followed);
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({
    topics: docs.map((doc) => toTopic(doc.id, doc.data() as StoredTopic, mine.has(doc.id), { uid: identity.uid, staff: false })),
    nextCursor: next,
  });
}

/** Everything this person proposed, whatever became of it: the waiting ones first. */
async function readMyTopics(response: Response, identity: Identity): Promise<void> {
  const [snapshot, followed] = await Promise.all([
    getFirestore().collection(TOPICS).where("createdBy", "==", identity.uid).limit(TOPICS_READ).get(),
    followedTopicIds(identity.uid),
  ]);
  const mine = new Set(followed);
  const topics = orderMine(
    snapshot.docs.map((doc) => {
      const data = doc.data() as StoredTopic;
      return {
        status: data.status,
        createdAtMs: data.createdAt?.toMillis() ?? 0,
        topic: toTopic(doc.id, data, mine.has(doc.id), { uid: identity.uid, staff: false }),
      };
    }),
  ).map((one) => one.topic);
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({ topics });
}

/**
 * The queue, oldest first, each with who asked, where they wanted it and the
 * approved topics it might be a twin of -- the three things a decision needs.
 */
async function readPendingTopics(response: Response, identity: Identity): Promise<void> {
  const role = await roleOf(identity);
  if (role === null) {
    response.status(403).json({ error: "Not yours", code: "NOT_YOURS" });
    return;
  }
  const reader = { uid: identity.uid, staff: true, owner: role === "owner" };
  const db = getFirestore();
  const snapshot = await db.collection(TOPICS).where("status", "==", "pending").limit(TOPICS_READ).get();
  const waiting = snapshot.docs
    .map((doc) => ({ id: doc.id, data: doc.data() as StoredTopic }))
    .sort((left, right) => (left.data.createdAt?.toMillis() ?? 0) - (right.data.createdAt?.toMillis() ?? 0));

  const topics = await Promise.all(
    waiting.map(async ({ id, data }) => {
      const pending = knownTopic(id, data);
      const word = pending.nameLower.split(" ")[0] ?? "";
      const candidates = word.length === 0
        ? []
        : (
            await db
              .collection(TOPICS)
              .where("status", "==", "approved")
              .where("nameLower", ">=", word)
              .where("nameLower", "<=", `${word}`)
              .orderBy("nameLower")
              .limit(SIMILAR_TOPICS + 1)
              .get()
          ).docs.map((doc) => ({ doc, known: knownTopic(doc.id, doc.data() as StoredTopic) }));
      const similar = similarTopics(pending, candidates.map((one) => one.known)).map((known) => {
        const found = candidates.find((one) => one.known.id === known.id)!;
        return toTopic(found.doc.id, found.doc.data() as StoredTopic, false, reader);
      });
      return {
        ...toTopic(id, data, false, reader),
        proposerName: mayKnowProposer(data, reader) ? data.proposerName : "",
        proposedAnonymously: data.proposedAnonymously === true,
        requestedSection: data.requestedSection ?? null,
        similar,
      };
    }),
  );

  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({ topics });
}

async function readTopic(response: Response, identity: Identity, topicId: string): Promise<void> {
  if (!isTopicId(topicId)) {
    response.status(400).json({ error: "Which topic?", code: "INVALID" });
    return;
  }
  const db = getFirestore();
  const [doc, follow] = await Promise.all([
    db.collection(TOPICS).doc(topicId).get(),
    db.collection(TOPIC_FOLLOWS).doc(followId(identity.uid, topicId)).get(),
  ]);
  if (!doc.exists) {
    response.status(404).json({ error: "No such topic", code: "NOT_FOUND" });
    return;
  }
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json(toTopic(doc.id, doc.data() as StoredTopic, follow.exists, { uid: identity.uid, staff: false }));
}

/**
 * Following a topic is following an approved word; a waiting one is a label,
 * not yet a place. Idempotent, and the topic's count moves only when the
 * follow is new, inside one transaction.
 */
async function followTopic(response: Response, identity: Identity, topicId: string): Promise<void> {
  if (identity.isAnonymous) {
    response.status(403).json({ error: "Sign in to follow", code: "NOT_SIGNED_IN" });
    return;
  }
  if (!isTopicId(topicId)) {
    response.status(400).json({ error: "Which topic?", code: "INVALID" });
    return;
  }
  const db = getFirestore();
  const topicRef = db.collection(TOPICS).doc(topicId);
  const already = await db.collection(TOPIC_FOLLOWS).where("follower", "==", identity.uid).count().get();
  if (already.data().count >= MAX_FOLLOWING) {
    response.status(409).json({ error: "Following too many topics", code: "TOO_MANY_FOLLOWING" });
    return;
  }

  const outcome = await db.runTransaction(async (transaction) => {
    const topic = await transaction.get(topicRef);
    if (!topic.exists) return "missing";
    if ((topic.data() as StoredTopic).status !== "approved") return "not_approved";
    const followRef = db.collection(TOPIC_FOLLOWS).doc(followId(identity.uid, topicId));
    if ((await transaction.get(followRef)).exists) return "already";
    transaction.set(followRef, { follower: identity.uid, topicId, createdAt: FieldValue.serverTimestamp() });
    transaction.update(topicRef, { followerCount: FieldValue.increment(1) });
    return "followed";
  });

  switch (outcome) {
    case "missing":
      response.status(404).json({ error: "No such topic", code: "NOT_FOUND" });
      return;
    case "not_approved":
      response.status(409).json({ error: "That topic is still waiting", code: "NOT_APPROVED" });
      return;
    default:
      response.status(200).json({ following: true });
  }
}

async function unfollowTopic(response: Response, identity: Identity, topicId: string): Promise<void> {
  if (!isTopicId(topicId)) {
    response.status(400).json({ error: "Which topic?", code: "INVALID" });
    return;
  }
  const db = getFirestore();
  const followRef = db.collection(TOPIC_FOLLOWS).doc(followId(identity.uid, topicId));
  const topicRef = db.collection(TOPICS).doc(topicId);
  await db.runTransaction(async (transaction) => {
    const [follow, topic] = await Promise.all([transaction.get(followRef), transaction.get(topicRef)]);
    if (!follow.exists) return;
    transaction.delete(followRef);
    if (topic.exists) {
      transaction.update(topicRef, { followerCount: FieldValue.increment(-1) });
    }
  });
  response.status(200).json({ following: false });
}

/**
 * A word on a topic: approved into a section or rejected by the owner or a
 * moderator, merged into another by the owner alone. The lists carrying it
 * are rewritten a page at a time; the topic changes with its line in the log.
 */
async function settleTopic(
  response: Response,
  identity: Identity,
  topicId: string,
  action: TopicAction,
  body: unknown,
): Promise<void> {
  const role = await roleOf(identity);
  if (role === null || (action === "merge" && role !== "owner")) {
    response.status(403).json({ error: "Not yours", code: "NOT_YOURS", ...(role === null ? {} : { detail: "owner_only" }) });
    return;
  }
  if (!isTopicId(topicId)) {
    response.status(400).json({ error: "Which topic?", code: "INVALID" });
    return;
  }
  const db = getFirestore();
  const ref = db.collection(TOPICS).doc(topicId);
  const snapshot = await ref.get();
  if (!snapshot.exists) {
    response.status(404).json({ error: "No such topic", code: "NOT_FOUND" });
    return;
  }
  const stored = snapshot.data() as StoredTopic;
  const topic = knownTopic(topicId, stored);

  const source = (body ?? {}) as Record<string, unknown>;
  let into: KnownTopic | null = null;
  if (action === "merge" && isTopicId(source.into)) {
    const target = await db.collection(TOPICS).doc(source.into).get();
    into = target.exists ? knownTopic(target.id, target.data() as StoredTopic) : null;
  }

  const openSections = action === "approve" && isSectionId(source.section)
    ? openSectionIds([await readSectionById(source.section)])
    : new Set<string>();
  const outcome = decideTopicAction(action, topic, { section: source.section, name: source.name, into, openSections });
  if (!outcome.ok) {
    refuseTopicAction(response, outcome.reason);
    return;
  }

  const moved = await countWhere(PUBLISHED, "topicId", topicId);
  await rewriteWhere(PUBLISHED, "topicId", topicId, outcome.lists);

  const update: Record<string, unknown> = { ...outcome.topic };
  if (typeof outcome.topic.name === "string") Object.assign(update, searchFieldsFor([outcome.topic.name]));
  if (outcome.decided) {
    update.decidedAt = FieldValue.serverTimestamp();
    update.decidedBy = identity.uid;
  }
  if (action === "merge" && into !== null) await moveTopicFollows(topicId, into.id);
  const batch = db.batch();
  if (action === "merge" && into !== null) {
    update.listCount = 0;
    batch.update(db.collection(TOPICS).doc(into.id), { listCount: FieldValue.increment(moved) });
  }
  if (action === "reject") {
    update.listCount = 0;
  }
  batch.update(ref, update);
  const what: AuditAction = action === "rename" ? "topic.edit" : (`topic.${action}` as AuditAction);
  const change = changedFields(stored as unknown as Record<string, unknown>, update);
  auditInBatch(batch, auditEntry(identity.uid, role, what, `${TOPICS}/${topicId}`, change.before, change.after));
  await batch.commit();
  // Again once the topic is merged and takes no new follows: one made in between is not left behind.
  if (action === "merge" && into !== null) await moveTopicFollows(topicId, into.id);

  const [fresh, follow] = await Promise.all([
    ref.get(),
    db.collection(TOPIC_FOLLOWS).doc(followId(identity.uid, topicId)).get(),
  ]);
  response.status(200).json(toTopic(topicId, fresh.data() as StoredTopic, follow.exists, { uid: identity.uid, staff: true }));
}

/**
 * A merged topic's followers follow the topic it went into, a page per
 * transaction so both counts move with the follows. Somebody following both
 * ends up with one. Cut short, it is finished by merging again.
 */
async function moveTopicFollows(from: string, into: string): Promise<void> {
  const db = getFirestore();
  const follows = db.collection(TOPIC_FOLLOWS);
  // Two writes a follow, and the two counts.
  const pageSize = WRITES_PER_BATCH / 2;
  const page = follows.where("topicId", "==", from).orderBy(FieldPath.documentId()).limit(pageSize);
  for (;;) {
    const moved = await db.runTransaction(async (transaction) => {
      const read = await transaction.get(page);
      if (read.empty) return 0;
      const rows = read.docs.map((doc) => ({
        ref: doc.ref,
        follower: doc.get("follower") as string,
        createdAt: doc.get("createdAt") ?? FieldValue.serverTimestamp(),
      }));
      const there = await transaction.getAll(...rows.map((row) => follows.doc(followId(row.follower, into))));
      const already = new Set(rows.filter((_, at) => there[at].exists).map((row) => row.follower));
      const landing = followsAfterMerge(rows, already);
      for (const row of landing) {
        transaction.set(follows.doc(followId(row.follower, into)), { follower: row.follower, topicId: into, createdAt: row.createdAt });
      }
      rows.forEach((row) => transaction.delete(row.ref));
      transaction.update(db.collection(TOPICS).doc(from), { followerCount: FieldValue.increment(-rows.length) });
      if (landing.length > 0) {
        transaction.update(db.collection(TOPICS).doc(into), { followerCount: FieldValue.increment(landing.length) });
      }
      return read.size;
    });
    if (moved < pageSize) return;
  }
}

/** A topic name's reservation: hashed, because a name may hold characters a document id may not. */
function topicReservationRef(nameLower: string): FirebaseFirestore.DocumentReference {
  return getFirestore().collection(TOPIC_NAMES).doc(createHash("sha256").update(nameLower).digest("hex"));
}

/** Inside a transaction: the topic other than `self` holding this name by its reservation. Reads only. */
async function topicNameHolder(
  transaction: FirebaseFirestore.Transaction,
  nameLower: string,
  self: string | null,
): Promise<KnownTopic | null> {
  const held = await transaction.get(topicReservationRef(nameLower));
  if (!held.exists) return null;
  const reservation = { key: held.get("key") as string, topicId: held.get("topicId") as string };
  if (!isTopicId(reservation.topicId)) return null;
  const holder = await transaction.get(getFirestore().collection(TOPICS).doc(reservation.topicId));
  const known = holder.exists ? knownTopic(holder.id, holder.data() as StoredTopic) : null;
  return topicReservationClash(nameLower, reservation, known, self) === null ? null : known;
}

async function topicNameTaken(
  transaction: FirebaseFirestore.Transaction,
  nameLower: string,
  self: string | null,
): Promise<string | null> {
  return (await topicNameHolder(transaction, nameLower, self))?.id ?? null;
}

function reserveTopicName(transaction: FirebaseFirestore.Transaction, nameLower: string, topicId: string): void {
  transaction.set(topicReservationRef(nameLower), { key: nameLower, topicId, reservedAt: FieldValue.serverTimestamp() });
}

/**
 * The owner or a moderator naming an approved topic outright, in an open
 * section, under a name no other topic approved or waiting already has:
 * checked against the stored topics first, then in the same transaction as
 * the write against the names reserved, so two at once cannot both land.
 */
async function createTopic(response: Response, identity: Identity, body: unknown): Promise<void> {
  const role = await roleOf(identity);
  if (role === null) {
    response.status(403).json({ error: "Not yours", code: "NOT_YOURS" });
    return;
  }
  const source = (body ?? {}) as Record<string, unknown>;
  const name = cleanTopicName(source.name);
  const db = getFirestore();
  const [sameName, section] = await Promise.all([
    name === null ? [] : db.collection(TOPICS).where("nameLower", "==", name.toLowerCase()).get()
      .then((snapshot) => snapshot.docs.map((doc) => knownTopic(doc.id, doc.data() as StoredTopic))),
    isSectionId(source.section) ? readSectionById(source.section) : null,
  ]);
  const decision = decideTopicCreation({
    name: source.name,
    section: source.section,
    openSections: openSectionIds([section]),
    sameName,
  });
  if (!decision.ok) {
    switch (decision.reason) {
      case "bad_name":
        response.status(400).json({ error: "A topic name is one to forty characters", code: "INVALID", detail: "name" });
        return;
      case "no_section":
        response.status(400).json({ error: "Which section?", code: "INVALID", detail: "section" });
        return;
      case "name_taken":
        topicNameRefused(response, decision.id);
        return;
    }
  }
  // Its translations at once, as `PATCH` takes them: a hundred new topics need no second call each.
  const names = source.names === undefined ? {} : readTopicNames(source.names);
  if (names === null) {
    const locale = refusedTopicLocale(source.names);
    response.status(400).json({ error: "A translation is one to forty characters, in one of the app's languages", code: "INVALID", detail: "names", ...(locale === null ? {} : { locale }) });
    return;
  }
  const asked = readTopicPictureId(source.pictureId);
  if (!asked.ok) return refuseSection(response, { code: "BAD_PICTURE", why: "missing" });
  const pictureFocus = readFocus(source.pictureFocus);
  if (pictureFocus === "invalid") return void response.status(400).json({ error: FOCUS_RANGE, code: "INVALID", detail: "pictureFocus" });
  const credit = typeof asked.pictureId === "string" ? await topicCredit(source.pictureAttribution, null) : undefined;
  if (credit !== undefined && typeof credit === "object" && "error" in credit) return badTopicCredit(response, credit.error);
  const pictureAttribution = typeof credit === "object" ? credit : null;
  // Named before it is written: its picture has to be copied into its own folder first.
  const ref = db.collection(TOPICS).doc();
  const picture = typeof asked.pictureId === "string"
    ? await copyTopicPicture(await readOwnPicture(identity.uid, asked.pictureId), ref.id, asked.pictureId)
    : null;
  if (picture !== null && !picture.ok) return refuseSection(response, { code: "BAD_PICTURE", why: picture.why });
  const created = await keepingOnlyIfWritten(picture?.path ?? null, () => db.runTransaction(async (transaction): Promise<{ taken: string } | { id: string }> => {
    const taken = await topicNameTaken(transaction, decision.nameLower, null);
    if (taken !== null) return { taken };
    transaction.set(ref, {
      picture: picture?.picture ?? null,
      ...(picture !== null && pictureAttribution !== null ? { pictureAttribution } : {}),
      ...(picture !== null && pictureFocus !== null ? { pictureFocus } : {}),
      name: decision.name,
      nameLower: decision.nameLower,
      names,
      ...searchFieldsFor([decision.name, ...Object.values(names)]),
      section: decision.section,
      status: "approved",
      requestedSection: decision.section,
      createdBy: identity.uid,
      proposerName: identity.name ?? "Anonymous",
      createdAt: FieldValue.serverTimestamp(),
      decidedAt: FieldValue.serverTimestamp(),
      decidedBy: identity.uid,
      listCount: 0,
      followerCount: 0,
      mergedInto: null,
    });
    reserveTopicName(transaction, decision.nameLower, ref.id);
    auditInTransaction(transaction, auditEntry(identity.uid, role, "topic.create", `${TOPICS}/${ref.id}`, null, {
      name: decision.name,
      names,
      section: decision.section,
      status: "approved",
      picture: picture?.picture ?? null,
    }));
    return { id: ref.id };
  }));
  if ("taken" in created) {
    if (picture !== null) await discardStoredPicture(picture.path);
    return topicNameRefused(response, created.taken);
  }
  const fresh = await db.collection(TOPICS).doc(created.id).get();
  response.status(201).json(toTopic(created.id, fresh.data() as StoredTopic, false, { uid: identity.uid, staff: true }));
}

/** `id` is the topic holding the name; `section`, where known, is that topic's section. */
function topicNameRefused(response: Response, id: string, section?: string | null): void {
  response.status(409).json({
    error: "There is a topic by that name already",
    code: "NAME_TAKEN",
    detail: id,
    id,
    ...(section === undefined ? {} : { section }),
  });
}

/**
 * The owner's or a moderator's edit of a topic: its name, its translations,
 * or both. A new name goes through the same checks as a new topic, and the
 * lists carrying the topic take the new name with them.
 */
async function editTopic(response: Response, identity: Identity, topicId: string, body: unknown): Promise<void> {
  const role = await roleOf(identity);
  if (role === null) {
    response.status(403).json({ error: "Not yours", code: "NOT_YOURS" });
    return;
  }
  if (!isTopicId(topicId)) {
    response.status(400).json({ error: "Which topic?", code: "INVALID" });
    return;
  }
  const db = getFirestore();
  const ref = db.collection(TOPICS).doc(topicId);
  const snapshot = await ref.get();
  if (!snapshot.exists) {
    response.status(404).json({ error: "No such topic", code: "NOT_FOUND" });
    return;
  }
  const stored = snapshot.data() as StoredTopic;
  const topic = knownTopic(topicId, stored);
  const edit = decideTopicEdit({ ...topic, names: stored.names ?? {} }, body);
  if (!edit.ok) {
    if (edit.reason === "bad_name") {
      response.status(400).json({
        error: edit.detail === "name" ? "A topic name is one to forty characters" : "A translation is one to forty characters, in one of the app's languages",
        code: "INVALID",
        detail: edit.detail,
        ...(edit.locale === undefined ? {} : { locale: edit.locale }),
      });
      return;
    }
    return edit.reason === "bad_picture"
      ? refuseSection(response, { code: "BAD_PICTURE", why: "missing" })
      : refuseTopicAction(response, edit.reason);
  }

  const nameLower = edit.nameLower;
  const renaming = nameLower !== undefined && nameLower !== topic.nameLower;
  if (renaming) {
    const same = await db.collection(TOPICS).where("nameLower", "==", nameLower).get();
    const twin = same.docs
      .map((doc) => knownTopic(doc.id, doc.data() as StoredTopic))
      .find((one) => one.id !== topicId && (one.status === "approved" || one.status === "pending"));
    if (twin) return topicNameRefused(response, twin.id);
  }
  const update: Record<string, unknown> = {};
  if (edit.name !== undefined) {
    update.name = edit.name;
    update.nameLower = edit.nameLower;
  }
  if (edit.names !== undefined) update.names = edit.names;
  if (edit.name !== undefined || edit.names !== undefined) {
    Object.assign(update, searchFieldsFor([edit.name ?? stored.name, ...Object.values(edit.names ?? stored.names ?? {})]));
  }
  const sentFocus = (body as Record<string, unknown> | null)?.pictureFocus;
  const pictureFocus = readFocus(sentFocus);
  if (pictureFocus === "invalid") return void response.status(400).json({ error: FOCUS_RANGE, code: "INVALID", detail: "pictureFocus" });
  const credit = await topicCredit((body as Record<string, unknown> | null)?.pictureAttribution, stored.pictureAttribution);
  if (credit !== undefined && typeof credit === "object" && "error" in credit) return badTopicCredit(response, credit.error);
  // A new picture is copied before the decision and removed again if the edit does not land.
  let copied: string | null = null;
  if (typeof edit.pictureId === "string") {
    const picture = await copyTopicPicture(await readOwnPicture(identity.uid, edit.pictureId), topicId, edit.pictureId);
    if (!picture.ok) return refuseSection(response, { code: "BAD_PICTURE", why: picture.why });
    copied = stored.picture?.url === picture.picture.url ? null : picture.path;
    update.picture = picture.picture;
  } else if (edit.pictureId === null) {
    update.picture = null;
  }
  // The credit goes with the picture: a new one without a credit, or none, takes the old credit away.
  const pictureAfter = "picture" in update ? (update.picture as SectionPicture | null)?.url ?? null : stored.picture?.url ?? null;
  const pictureChanged = pictureAfter !== (stored.picture?.url ?? null);
  if (typeof credit === "object" && pictureAfter !== null) update.pictureAttribution = credit;
  else if (credit === "cleared" || ((pictureChanged || pictureAfter === null) && stored.pictureAttribution)) update.pictureAttribution = null;
  // The focus goes with the picture too: a new one without a focus, or none, shows from the centre.
  if (sentFocus !== undefined && pictureAfter !== null) update.pictureFocus = pictureFocus;
  else if ((pictureChanged || pictureAfter === null) && stored.pictureFocus) update.pictureFocus = null;

  type Saved = { replaced: string | null } | "settled" | { taken: string };
  const saved = await keepingOnlyIfWritten(copied, () => db.runTransaction(async (transaction): Promise<Saved> => {
    const fresh = await transaction.get(ref);
    const status = fresh.get("status");
    if (!fresh.exists || (status !== "approved" && status !== "pending")) return "settled";
    const taken = renaming ? await topicNameTaken(transaction, nameLower, topicId) : null;
    if (taken !== null) return { taken };
    if (Object.keys(update).length > 0) transaction.update(ref, update);
    if (renaming) reserveTopicName(transaction, nameLower, topicId);
    const change = changedFields(stored as unknown as Record<string, unknown>, update);
    if (change.after !== null) {
      auditInTransaction(transaction, auditEntry(identity.uid, role, "topic.edit", `${TOPICS}/${topicId}`, change.before, change.after));
    }
    // The picture this edit replaces, as the topic says now rather than when it was first read.
    const before = (fresh.get("picture") as SectionPicture | null | undefined)?.url;
    const after = (update.picture as SectionPicture | null | undefined)?.url;
    return { replaced: "picture" in update ? replacedTopicPicture(topicId, before, after) : null };
  }));
  if (typeof saved === "string" || "taken" in saved) {
    if (copied !== null) await discardStoredPicture(copied);
    if (saved === "settled") return refuseTopicAction(response, "settled");
    return topicNameRefused(response, saved.taken);
  }
  if (saved.replaced !== null) await discardStoredPicture(saved.replaced);
  if (edit.name !== undefined && edit.name !== topic.name) {
    await rewriteWhere(PUBLISHED, "topicId", topicId, { topicName: edit.name });
  }

  const [fresh, follow] = await Promise.all([
    ref.get(),
    db.collection(TOPIC_FOLLOWS).doc(followId(identity.uid, topicId)).get(),
  ]);
  response.status(200).json(toTopic(topicId, fresh.data() as StoredTopic, follow.exists, { uid: identity.uid, staff: true }));
}

/** The owner removing a topic no list carries any more; whoever followed it stops. */
/**
 * Whether the topic a list is about to join is gone, read in the publishing transaction: a topic deleted
 * after the list's place was decided must not be named by it (Codex audit PX17, B15, 03.12.2026).
 */
export async function joinsGoneTopic(transaction: FirebaseFirestore.Transaction, topicId: string): Promise<boolean> {
  return !(await transaction.get(getFirestore().collection(TOPICS).doc(topicId))).exists;
}

export async function deleteTopic(response: Response, identity: Identity, topicId: string): Promise<void> {
  const role = await roleOf(identity);
  if (role !== "owner") {
    response.status(403).json({ error: "Not yours", code: "NOT_YOURS", ...(role === null ? {} : { detail: "owner_only" }) });
    return;
  }
  if (!isTopicId(topicId)) {
    response.status(400).json({ error: "Which topic?", code: "INVALID" });
    return;
  }
  const db = getFirestore();
  const ref = db.collection(TOPICS).doc(topicId);
  // The topic read, its lists counted and the topic deleted in one transaction: a list published into it
  // meanwhile is either counted here or finds it gone (`joinsGoneTopic`), so no list names a topic that is
  // not there (Codex audit PX17, B15, 03.12.2026).
  const outcome = await db.runTransaction(async (transaction): Promise<"gone" | "deleted" | number> => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) return "gone";
    const lists = (await transaction.get(db.collection(PUBLISHED).where("topicId", "==", topicId).count())).data().count;
    if (!decideTopicDeletion(lists).ok) return lists;
    const stored = snapshot.data() as StoredTopic;
    transaction.delete(ref);
    auditInTransaction(transaction, auditEntry(identity.uid, role, "topic.delete", `${TOPICS}/${topicId}`, { name: stored.name, status: stored.status }, null));
    return "deleted";
  });
  if (outcome === "gone") {
    response.status(404).json({ error: "No such topic", code: "NOT_FOUND" });
    return;
  }
  if (typeof outcome === "number") {
    response.status(409).json({ error: "Lists still carry that topic", code: "NOT_EMPTY", detail: "lists", lists: outcome });
    return;
  }
  await deleteWhere(TOPIC_FOLLOWS, "topicId", topicId);
  // Public by address; with the topic gone nothing names them.
  await discardTopicPictures(topicId);
  response.status(204).send();
}

function refuseTopicAction(
  response: Response,
  reason: "no_section" | "bad_name" | "settled" | "no_target" | "target_not_approved" | "itself",
): void {
  switch (reason) {
    case "no_section":
      response.status(400).json({ error: "Approving needs a section", code: "INVALID" });
      return;
    case "bad_name":
      response.status(400).json({ error: "A topic name is one to forty characters", code: "INVALID" });
      return;
    case "settled":
      response.status(409).json({ error: "That topic has been decided already", code: "SETTLED" });
      return;
    case "no_target":
      response.status(400).json({ error: "Merge into which topic?", code: "INVALID" });
      return;
    case "target_not_approved":
      response.status(400).json({ error: "Merge into an approved topic", code: "INVALID" });
      return;
    case "itself":
      response.status(400).json({ error: "A topic cannot be merged into itself", code: "INVALID" });
      return;
  }
}

/**
 * A moderator moves one list: into a topic, which brings its section, or into
 * a section, which keeps the list's topic only while the two still agree.
 */
async function moveList(response: Response, identity: Identity, listId: string, body: unknown): Promise<void> {
  const role = await roleOf(identity);
  if (role === null) {
    response.status(403).json({ error: "Not yours", code: "NOT_YOURS" });
    return;
  }
  const db = getFirestore();
  const source = (body ?? {}) as Record<string, unknown>;
  const intoTopic = Object.prototype.hasOwnProperty.call(source, "topicId") && source.topicId !== null;
  if (intoTopic && !isTopicId(source.topicId)) {
    response.status(400).json({ error: "Which topic?", code: "INVALID" });
    return;
  }
  // Sections are read through their cache, which seeds the built-ins; the list and the topics inside the transaction.
  const asked = intoTopic ? null : isSectionId(source.category) ? await readSectionById(source.category) : null;
  if (!intoTopic && (asked === null || asked.status !== "approved")) {
    response.status(400).json({ error: "Which section?", code: "INVALID" });
    return;
  }

  type Moved = "moved" | "missing" | "bad_topic";
  const ref = db.collection(PUBLISHED).doc(listId);
  if (role !== "owner" && await refusedAsStaffTarget(response, role, ((await ref.get()).get("authorUid") as string | undefined) ?? null)) return;
  // One transaction, so two moves at once each take the list from where the other left it, and count it once.
  const moved = await db.runTransaction(async (transaction): Promise<Moved> => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) return "missing";
    const stored = snapshot.data() as StoredList;
    const from = stored.topicId ?? null;

    let update: { category: string; topicId: string | null; topicName: string | null; proposedSection: null };
    if (intoTopic) {
      const target = await transaction.get(db.collection(TOPICS).doc(source.topicId as string));
      const topic = target.exists ? (target.data() as StoredTopic) : null;
      if (!topic || topic.status !== "approved" || topic.section === null) return "bad_topic";
      update = { category: topic.section, topicId: target.id, topicName: topic.name, proposedSection: null };
    } else {
      const category = (asked as SectionRecord).id;
      let keeps = false;
      if (from !== null && !Object.prototype.hasOwnProperty.call(source, "topicId")) {
        const current = await transaction.get(db.collection(TOPICS).doc(from));
        keeps = current.exists && (current.data() as StoredTopic).section === category;
      }
      update = keeps
        ? { category, topicId: from, topicName: stored.topicName ?? null, proposedSection: null }
        : { category, topicId: null, topicName: null, proposedSection: null };
    }

    const movedByStaff = recordStaffMove(
      readMovedByStaff(stored.movedByStaff),
      { category: stored.category, topicId: from },
      { category: update.category, topicId: update.topicId },
    );
    // Content (a board may name the place in a form `holdStaffMoves` cannot map back): an Update from before the
    // move is compared with the list, and one that says the same is `unchanged` (14.12.2026).
    transaction.update(ref, { ...update, movedByStaff: movedByStaff ?? FieldValue.delete(), revision: revisionOf(stored) + 1, ...contentWritten() });
    const change = changedFields(stored as unknown as Record<string, unknown>, update);
    auditInTransaction(transaction, auditEntry(identity.uid, role, "list.move", `${PUBLISHED}/${listId}`, change.before, change.after));
    if (from !== null && from !== update.topicId) {
      transaction.update(db.collection(TOPICS).doc(from), { listCount: FieldValue.increment(-1) });
    }
    if (update.topicId !== null && update.topicId !== from) {
      transaction.update(db.collection(TOPICS).doc(update.topicId), { listCount: FieldValue.increment(1) });
    }
    return "moved";
  });
  if (moved === "missing") {
    response.status(404).json({ error: "No such list", code: "NOT_FOUND" });
    return;
  }
  if (moved === "bad_topic") {
    response.status(400).json({ error: "Move into an approved topic", code: "INVALID" });
    return;
  }
  response.status(204).send();
}

/**
 * Who may decide besides the owner. The owner and the moderators may see who
 * they are; only the owner appoints, removes, or looks for somebody to
 * appoint: a moderator who could make moderators would make the role mean nothing.
 */
async function routeModerators(
  method: string,
  rest: string[],
  query: Record<string, unknown>,
  body: unknown,
  response: Response,
  identity: Identity,
): Promise<void> {
  const [first = "", second = ""] = rest;
  const role = await roleOf(identity);
  if (method === "GET" && first === "") {
    if (role === null) {
      response.status(403).json({ error: "Not yours", code: "NOT_YOURS" });
      return;
    }
    return await readModerators(response, role);
  }
  if (role !== "owner") {
    response.status(403).json({ error: "Not yours", code: "NOT_YOURS", ...(role === null ? {} : { detail: "owner_only" }) });
    return;
  }
  if (method === "GET" && first === CANDIDATES_PATH && second === "") {
    return await readCandidates(response, query.q);
  }
  if (rest.length !== 1 || !isUid(first)) {
    response.status(400).json({ error: "Which person?", code: "INVALID" });
    return;
  }
  if (method === "POST") return await appoint(response, identity, first, body);
  if (method === "DELETE") return await removeModerator(response, identity, first);
  response.status(405).json({ error: "Use GET, POST or DELETE" });
}

/** The owner lifting a ban, whoever set it. */
async function routeBans(method: string, rest: string[], response: Response, identity: Identity): Promise<void> {
  const role = await roleOf(identity);
  if (role !== "owner") {
    response.status(403).json({ error: "Not yours", code: "NOT_YOURS", ...(role === null ? {} : { detail: "owner_only" }) });
    return;
  }
  const [uid = ""] = rest;
  if (rest.length !== 1 || !isUid(uid)) {
    response.status(400).json({ error: "Which person?", code: "INVALID" });
    return;
  }
  if (method !== "DELETE") {
    response.status(405).json({ error: "Use DELETE" });
    return;
  }
  await liftBanLogged(identity.uid, role, uid);
  response.status(204).send();
}

/** Names, addresses and faces from Auth, a hundred accounts a call; an account Auth no longer has is left out. */
async function accountsOf(uids: string[]): Promise<Map<string, Person>> {
  const found = new Map<string, Person>();
  for (const part of chunked(uids, 100)) {
    const result = await getAuth().getUsers(part.map((uid) => ({ uid })));
    for (const user of result.users) {
      found.set(user.uid, {
        uid: user.uid,
        name: user.displayName ?? "",
        email: (user.email ?? "").toLowerCase(),
        photoUrl: user.photoURL?.startsWith("https://") ? user.photoURL : null,
      });
    }
  }
  return found;
}

/**
 * The moderators, each with what they were appointed under and what their
 * account says now. Their addresses go to the owner alone.
 */
async function readModerators(response: Response, role: Role): Promise<void> {
  const snapshot = await getFirestore().collection(ROLES).where("moderator", "==", true).get();
  const accounts = await accountsOf(snapshot.docs.map((doc) => doc.id));
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({
    moderators: snapshot.docs.map((doc) => {
      const account = accounts.get(doc.id);
      return {
        uid: doc.id,
        name: (doc.get("name") as string | undefined) || account?.name || "",
        photoUrl: (doc.get("photoUrl") as string | null | undefined) ?? account?.photoUrl ?? null,
        ...(role === "owner" ? { email: account?.email || null } : {}),
        appointedAt: (doc.get("appointedAt") as FirebaseFirestore.Timestamp | undefined)?.toMillis() ?? 0,
      };
    }),
  });
}

/**
 * Every account somebody could be appointed from. Auth can be listed but not
 * searched, so the list is kept a few minutes rather than read per keystroke,
 * and stops at ten thousand accounts read.
 */
const peopleIndex = new TimedCache<Person[]>(PEOPLE_TTL_MS);

async function loadPeople(): Promise<Person[]> {
  const people: Person[] = [];
  let listed = 0;
  let pageToken: string | undefined;
  do {
    const page = await getAuth().listUsers(1000, pageToken);
    listed += page.users.length;
    for (const user of page.users) {
      const person = personOf(user);
      if (person !== null) people.push(person);
    }
    pageToken = page.pageToken;
  } while (pageToken !== undefined && listed < MAX_INDEXED_ACCOUNTS);
  return people;
}

/** People to appoint, by the start of their name or address; fewer than two characters ask nothing. */
async function readCandidates(response: Response, typed: unknown): Promise<void> {
  const wanted = typeof typed === "string" ? typed.trim() : "";
  const people = wanted.length < MIN_QUERY_LENGTH ? [] : matchPeople(await peopleIndex.get(loadPeople), wanted);
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({ people });
}

/**
 * The owner appointing somebody: only an account signed in with a real
 * provider, since a mistyped uid would otherwise appoint nobody without a
 * word. The name and face come from the account unless the owner gives them.
 */
async function appoint(response: Response, identity: Identity, uid: string, body: unknown): Promise<void> {
  if (uid === identity.uid) {
    response.status(409).json({ error: "You already decide here", code: "YOURSELF" });
    return;
  }
  let person: Person | null;
  try {
    person = personOf(await getAuth().getUser(uid));
  } catch (error) {
    if ((error as { code?: unknown } | null)?.code !== "auth/user-not-found") throw error;
    response.status(404).json({ error: "No such account", code: "NOT_FOUND" });
    return;
  }
  if (person === null) {
    response.status(400).json({ error: "Only a signed-in account can decide here", code: "INVALID", detail: "uid" });
    return;
  }
  const source = (body ?? {}) as Record<string, unknown>;
  const name = cleanText(source.name, MAX_TITLE_LENGTH) ?? person.name;
  const photoUrl = typeof source.photoUrl === "string" && source.photoUrl.startsWith("https://") ? source.photoUrl : person.photoUrl;
  const db = getFirestore();
  const ref = db.collection(ROLES).doc(uid);
  const was = await ref.get();
  const batch = db.batch();
  batch.set(ref, {
    moderator: true,
    appointedBy: identity.uid,
    appointedAt: FieldValue.serverTimestamp(),
    name,
    photoUrl,
  });
  auditInBatch(batch, auditEntry(identity.uid, "owner", "moderator.appoint", `${ROLES}/${uid}`,
    { moderator: was.exists && was.get("moderator") === true }, { moderator: true, name }));
  await batch.commit();
  response.status(200).json({ uid, moderator: true });
}

async function removeModerator(response: Response, identity: Identity, uid: string): Promise<void> {
  const db = getFirestore();
  const ref = db.collection(ROLES).doc(uid);
  const was = await ref.get();
  const batch = db.batch();
  batch.delete(ref);
  if (was.exists) {
    auditInBatch(batch, auditEntry(identity.uid, "owner", "moderator.remove", `${ROLES}/${uid}`,
      { moderator: was.get("moderator") === true, name: (was.get("name") as string | undefined) ?? "" }, { moderator: false }));
  }
  await batch.commit();
  response.status(204).send();
}

type CopiedPicture = { ok: true; path: string; picture: SectionPicture } | { ok: false; why: PictureRefusal };

/**
 * A topic's picture, checked like a section's (JPEG, PNG or WebP, sixteen by
 * ten, wide enough) and copied to its public folder.
 */
async function copyTopicPicture(bytes: Buffer | null, topicId: string, pictureId: string): Promise<CopiedPicture> {
  const judged = judgePicture(bytes);
  if (!judged.ok || bytes === null) return { ok: false, why: judged.ok ? "missing" : judged.why };
  const path = topicPicturePath(topicId, pictureId);
  await publishSectionPicture(path, bytes, CONTENT_TYPES[judged.size.format]);
  return { ok: true, path, picture: { url: addressOf(bucketName(), path), width: judged.size.width, height: judged.size.height } };
}

/**
 * One section's lists as the staff see them: lists under review too, and
 * the real author beside the public fields, though on an anonymous list only
 * the owner is told who that is. Narrowed to a topic, to the lists with none,
 * or to the lists whose topic is not an approved topic of the section.
 */
async function readAdminLists(response: Response, identity: Identity, query: Record<string, unknown>): Promise<void> {
  const role = await roleOf(identity);
  if (role === null) {
    response.status(403).json({ error: "Not yours", code: "NOT_YOURS" });
    return;
  }
  const asked = readAdminListsQuery(query);
  if (!asked.ok) {
    response.status(400).json({ error: "Which section's lists?", code: "INVALID", detail: asked.detail });
    return;
  }
  const collection = getFirestore().collection(PUBLISHED);
  // A topic's lists are read by topic, whose indexes exist, and kept to the section here.
  const base = readsBySection(asked.topic)
    ? collection.where("category", "==", asked.section)
    : collection.where("topicId", "==", asked.topic);
  let ordered = base.orderBy(asked.sort === "popular" ? "takeCount" : "updatedAt", "desc");
  if (asked.after !== null) {
    const previous = await collection.doc(asked.after).get();
    if (!previous.exists) {
      response.status(409).json({ error: "That page is gone", code: "CURSOR_GONE" });
      return;
    }
    ordered = ordered.startAfter(previous);
  }
  // For "other": the topics the rows read so far name, and which of them are approved here.
  const approvedHere = new Set<string>();
  const looked = new Set<string>();
  const page = await fillVisible(
    async (last) => {
      const docs = (await (last ? ordered.startAfter(last) : ordered).limit(FEED_PAGE_SIZE).get()).docs;
      if (asked.topic === "other") await lookUpTopics(docs, asked.section, looked, approvedHere);
      return docs;
    },
    (doc: FirebaseFirestore.QueryDocumentSnapshot) => adminKeeps(doc.data(), asked.section, asked.topic, approvedHere),
    FEED_PAGE_SIZE,
    { resumeFromHidden: true },
  );
  const proposals = await proposalsWaitedFor(page.rows);
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({
    lists: page.rows.map((doc) => {
      const data = doc.data() as StoredList;
      return {
        ...toSummary(doc.id, data, identity),
        underReview: data.underReview === true,
        publishedBy: publishedByFor(data, role === "owner"),
        ...waitingFor(data.proposedSection, proposals),
        // The list menu's state (17.12.2026).
        marks: staffMarksOf(data),
      };
    }),
    nextCursor: page.next?.id ?? null,
  });
}

/** Reads the topics these lists name that were not read yet, and notes the ones approved into `section`. */
async function lookUpTopics(
  docs: readonly FirebaseFirestore.QueryDocumentSnapshot[],
  section: string,
  looked: Set<string>,
  approvedHere: Set<string>,
): Promise<void> {
  const ids = [...new Set(docs.map((doc) => doc.get("topicId")).filter(isTopicId))].filter((id) => !looked.has(id));
  if (ids.length === 0) return;
  ids.forEach((id) => looked.add(id));
  const db = getFirestore();
  const topics = await db.getAll(...ids.map((id) => db.collection(TOPICS).doc(id)));
  for (const topic of topics) {
    if (topic.exists && topic.get("status") === "approved" && topic.get("section") === section) approvedHere.add(topic.id);
  }
}

type TopicApproval =
  | { refused: "missing" | "settled" | "bad_section" | "bad_name" }
  | { taken: Pick<KnownTopic, "id" | "section"> }
  | { done: true };

/**
 * A proposal approved as a topic inside a section that exists: in one
 * transaction the topic is made, under the proposal's name or a better one
 * and with its picture, the proposal is marked merged into the section and
 * the topic, and the names change hands. The lists waiting for it move after,
 * and asking again finishes a move cut short.
 */
async function approveAsTopic(response: Response, identity: Identity, id: string, body: unknown): Promise<void> {
  const role = await roleFor(response, identity, "approve");
  if (role === null) return;
  const source = (body ?? {}) as Record<string, unknown>;
  const [proposal, section] = await Promise.all([
    isSectionId(id) ? readSectionById(id) : null,
    isSectionId(source.section) ? readSectionById(source.section) : null,
  ]);
  const early = decideApproveAsTopic(proposal, section, body);
  if (!early.ok) return refuseTopicApproval(response, early.reason);
  if (early.resume) return await finishTopicApproval(response, identity, id, early.section, early.topicId);

  const db = getFirestore();
  const same = await db.collection(TOPICS).where("nameLower", "==", early.nameLower).get();
  const twin = same.docs
    .map((doc) => knownTopic(doc.id, doc.data() as StoredTopic))
    .find((one) => one.status === "approved" || one.status === "pending");
  if (twin) return topicNameRefused(response, twin.id, twin.section);

  // The proposal's picture goes public as the topic's; a proposal whose copy is gone makes a topic without one.
  const topicRef = db.collection(TOPICS).doc();
  const privatePath = (proposal as SectionRecord).proposalPicture;
  const picture = privatePath === null
    ? null
    : await copyTopicPicture(await readStoredPicture(privatePath), topicRef.id, pictureIdOf(privatePath));
  const kept = picture?.ok ? picture : null;

  const ref = db.collection(SECTIONS).doc(id);
  const outcome = await keepingOnlyIfWritten(kept?.path ?? null, () => db.runTransaction(async (transaction): Promise<TopicApproval> => {
    const [fresh, place] = await Promise.all([transaction.get(ref), transaction.get(db.collection(SECTIONS).doc(early.section))]);
    const current = fresh.exists ? sectionRecord(id, fresh.data() as StoredSection) : null;
    const target = place.exists ? sectionRecord(place.id, place.data() as StoredSection) : null;
    const again = decideApproveAsTopic(current, target, body);
    if (!again.ok) return { refused: again.reason };
    if (again.resume || current === null) return { refused: "settled" };
    const taken = await topicNameHolder(transaction, again.nameLower, null);
    if (taken !== null) return { taken: { id: taken.id, section: taken.section } };
    const released = await ownReservations(transaction, releasedNames(namesAfter(current, {}), []), id);
    transaction.set(topicRef, {
      name: again.name,
      nameLower: again.nameLower,
      names: again.names,
      ...searchFieldsFor([again.name, ...Object.values(again.names)]),
      section: again.section,
      status: "approved",
      requestedSection: again.section,
      createdBy: current.proposerUid ?? identity.uid,
      proposerName: current.proposerName ?? identity.name ?? "Anonymous",
      createdAt: FieldValue.serverTimestamp(),
      decidedAt: FieldValue.serverTimestamp(),
      decidedBy: identity.uid,
      listCount: 0,
      followerCount: 0,
      mergedInto: null,
      picture: kept?.picture ?? null,
    });
    reserveTopicName(transaction, again.nameLower, topicRef.id);
    released.forEach((one) => transaction.delete(one));
    transaction.update(ref, {
      status: "merged",
      mergedInto: again.section,
      mergedTopicId: topicRef.id,
      decidedAs: APPROVE_AS_TOPIC,
      decidedAt: FieldValue.serverTimestamp(),
      decidedBy: identity.uid,
      unfinished: true,
    });
    auditInTransaction(transaction, auditEntry(identity.uid, role, "section.approve_as_topic", `${SECTIONS}/${id}`,
      { status: current.status }, { status: "merged", mergedInto: again.section, mergedTopicId: topicRef.id }));
    auditInTransaction(transaction, auditEntry(identity.uid, role, "topic.create", `${TOPICS}/${topicRef.id}`, null,
      { name: again.name, section: again.section, status: "approved", picture: kept?.picture ?? null, fromProposal: id }));
    return { done: true };
  }));
  if (!("done" in outcome)) {
    if (kept !== null) await discardStoredPicture(kept.path);
    if ("taken" in outcome) return topicNameRefused(response, outcome.taken.id, outcome.taken.section);
    return refuseTopicApproval(response, outcome.refused);
  }
  await finishTopicApproval(response, identity, id, early.section, topicRef.id);
}

type TopicMerge = { refused: "missing" | "settled" | "bad_topic" } | { done: true };

/**
 * A proposal merged into a topic that exists: in one transaction the
 * proposal is marked merged into the topic and its section, and lets its
 * names go. The lists waiting for it move after, as for a topic made from
 * it, and asking again finishes a move cut short. The topic keeps its own
 * picture; the proposal's private copy is deleted.
 */
async function mergeIntoTopic(response: Response, identity: Identity, id: string, body: unknown): Promise<void> {
  const role = await roleFor(response, identity, "approve");
  if (role === null) return;
  const db = getFirestore();
  const topicId = mergeTopicId(body);
  const [proposal, held] = await Promise.all([
    isSectionId(id) ? readSectionById(id) : null,
    topicId === null ? null : db.collection(TOPICS).doc(topicId).get(),
  ]);
  const topic = held?.exists ? knownTopic(held.id, held.data() as StoredTopic) : null;
  // Read through the built-ins, which seeds them, so the transaction finds a built-in section too.
  const section = topic?.section ? await readSectionById(topic.section) : null;
  const early = decideMergeIntoTopic(proposal, topic, section);
  if (!early.ok) return refuseTopicMerge(response, early.reason);
  if (early.resume) return await finishTopicApproval(response, identity, id, early.section, early.topicId);

  const ref = db.collection(SECTIONS).doc(id);
  const outcome = await db.runTransaction(async (transaction): Promise<TopicMerge> => {
    const [fresh, topicNow, place] = await Promise.all([
      transaction.get(ref),
      transaction.get(db.collection(TOPICS).doc(early.topicId)),
      transaction.get(db.collection(SECTIONS).doc(early.section)),
    ]);
    const current = fresh.exists ? sectionRecord(id, fresh.data() as StoredSection) : null;
    const into = topicNow.exists ? knownTopic(topicNow.id, topicNow.data() as StoredTopic) : null;
    const target = place.exists ? sectionRecord(place.id, place.data() as StoredSection) : null;
    const again = decideMergeIntoTopic(current, into, target);
    if (!again.ok) return { refused: again.reason };
    if (again.resume || current === null) return { refused: "settled" };
    const released = await ownReservations(transaction, releasedNames(namesAfter(current, {}), []), id);
    released.forEach((one) => transaction.delete(one));
    transaction.update(ref, {
      status: "merged",
      mergedInto: again.section,
      mergedTopicId: again.topicId,
      decidedAs: MERGE_INTO_TOPIC,
      decidedAt: FieldValue.serverTimestamp(),
      decidedBy: identity.uid,
      unfinished: true,
    });
    auditInTransaction(transaction, auditEntry(identity.uid, role, "section.merge_into_topic", `${SECTIONS}/${id}`,
      { status: current.status }, { status: "merged", mergedInto: again.section, mergedTopicId: again.topicId }));
    return { done: true };
  });
  if (!("done" in outcome)) return refuseTopicMerge(response, outcome.refused);
  await finishTopicApproval(response, identity, id, early.section, early.topicId);
}

function refuseTopicMerge(response: Response, reason: "missing" | "settled" | "bad_topic"): void {
  if (reason === "bad_topic") {
    response.status(400).json({ error: "Merge it into an approved topic of an open section", code: "INVALID", detail: "topic" });
    return;
  }
  refuseTopicApproval(response, reason);
}

/**
 * The lists that waited for the proposal move into the topic it became, or
 * wherever that topic was merged since; into the section without a topic
 * when it was rejected or deleted. A page at a time, each page in one
 * transaction with what it adds to the topic's count: only lists still
 * waiting are moved, so finishing twice counts nothing twice.
 */
async function finishTopicApproval(
  response: Response,
  identity: Identity,
  proposalId: string,
  section: string,
  topicId: string,
): Promise<void> {
  const db = getFirestore();
  const waiting = db
    .collection(PUBLISHED)
    .where("proposedSection", "==", proposalId)
    .orderBy(FieldPath.documentId())
    .limit(WRITES_PER_BATCH);
  let live = await liveTopic(topicId);
  for (let stale = 0; ; ) {
    const moved = await db.runTransaction(async (transaction): Promise<number | "stale"> => {
      const topicRef = live === null ? null : db.collection(TOPICS).doc(live.id);
      // Read again with the page: a topic merged or rejected in between sends the lists elsewhere.
      const topicNow = topicRef === null ? null : await transaction.get(topicRef);
      if (topicRef !== null && !(topicNow?.exists && "live" in topicHop(topicNow.data() as StoredTopic))) return "stale";
      const page = await transaction.get(waiting);
      const change = live === null
        ? { category: section, topicId: null, topicName: null, proposedSection: null }
        : { category: live.section ?? section, topicId: live.id, topicName: live.name, proposedSection: null };
      page.docs.forEach((doc) => transaction.update(doc.ref, change));
      if (topicRef !== null && page.size > 0) transaction.update(topicRef, { listCount: FieldValue.increment(page.size) });
      return page.size;
    });
    if (moved === "stale") {
      if (++stale > MAX_TOPIC_HOPS) throw new Error(`Topic ${topicId} kept changing while its lists moved`);
      live = await liveTopic(topicId);
      continue;
    }
    if (moved < WRITES_PER_BATCH) break;
  }
  await discardProposalPicture(proposalId);
  await db.collection(SECTIONS).doc(proposalId).update({ unfinished: false, proposalPicture: null, proposalPictureUrl: null });
  await bumpSectionsVersion();
  forgetSections();
  // The topic the lists are in now, or the one the proposal became when they are in none.
  const shownId = live?.id ?? topicId;
  const [fresh, proposal] = await Promise.all([db.collection(TOPICS).doc(shownId).get(), readSectionById(proposalId)]);
  response.status(200).json({
    topic: fresh.exists ? toTopic(shownId, fresh.data() as StoredTopic, false, { uid: identity.uid, staff: true }) : null,
    proposal: proposal === null ? null : sectionView(proposal, { uid: identity.uid, moderator: true }, noStats(proposalId), false),
  });
}

function refuseTopicApproval(response: Response, reason: "missing" | "settled" | "bad_section" | "bad_name"): void {
  switch (reason) {
    case "missing":
      return noSuchSection(response);
    case "settled":
      response.status(409).json({ error: "That section has been decided already", code: "SETTLED" });
      return;
    case "bad_section":
      response.status(400).json({ error: "Approve it into an open section", code: "INVALID", detail: "section" });
      return;
    case "bad_name":
      response.status(400).json({ error: "A topic name is one to forty characters", code: "INVALID", detail: "name" });
      return;
  }
}

/** Paths under lists/admin: how much is waiting for the owner and the moderators, and a section's lists as they see them. */
async function routeAdmin(
  method: string,
  rest: string[],
  query: Record<string, unknown>,
  body: unknown,
  response: Response,
  identity: Identity,
): Promise<void> {
  // The Community tab (17.12.2026).
  if (await routeCommunityAdmin(method, rest, query, body, response, identity)) return;
  // Updates waiting for staff (src/updateReview.ts, 29.11.2026).
  if (rest[0] === UPDATES_PATH) {
    if (method === "GET" && rest.length === 1) return await readHeldUpdates(response, identity);
    if (method === "GET" && rest.length === 2) return await readHeldUpdate(response, identity, rest[1]!);
    if (method === "POST" && rest.length === 3 && rest[2] === "approve") return await approveUpdate(response, identity, rest[1]!, body);
    if (method === "POST" && rest.length === 3 && rest[2] === "refuse") return await refuseUpdate(response, identity, rest[1]!, body);
  }
  if (method === "GET" && rest.length === 1 && rest[0] === "counts") {
    return await readAdminCounts(response, identity);
  }
  if (rest[0] === ADMIN_PUSH_PATH || rest[0] === ADMIN_SEARCH_WAITS_PATH || rest[0] === FEED_TOP_PATH) {
    // The owner's alone: pushes, telling the people who wait for a search, the feed's top (11.12.2026).
    const role = await roleOf(identity);
    if (role !== "owner") return void response.status(403).json({ error: "Not yours", code: "NOT_YOURS", ...(role === null ? {} : { detail: "owner_only" }) });
    if (rest[0] === ADMIN_PUSH_PATH) return await routeOwnerPush(method, rest.slice(1), query, body, response, identity);
    if (rest[0] === ADMIN_SEARCH_WAITS_PATH) return await routeSearchNotice(method, rest.slice(1), query, body, response, identity);
    if (rest.length === 1 && method === "GET") return await readFeedTopAdmin(response, identity);
    if (rest.length === 1 && method === "PUT") return await saveFeedTopAdmin(response, identity, body);
  }
  if (method === "GET" && rest.length === 1 && rest[0] === "lists") {
    return await readAdminLists(response, identity, query);
  }
  if (method === "GET" && rest.length === 1 && rest[0] === APPROVALS_PATH) {
    return await readApprovals(response, identity);
  }
  // Usage statistics: the owner's, not the moderators' -- the searches people typed are in it.
  if (method === "GET" && rest.length === 1 && rest[0] === STATS_PATH) {
    return await routeAdminStats(query, response, (await roleOf(identity)) === "owner");
  }
  if (method === "GET" && rest.length === 1 && rest[0] === JOBS_PATH) {
    const role = await roleOf(identity);
    if (role !== "owner") return void response.status(403).json({ error: "Not yours", code: "NOT_YOURS", ...(role === null ? {} : { detail: "owner_only" }) });
    response.setHeader("Cache-Control", "no-store");
    return void response.status(200).json(await readJobs(Date.now()));
  }
  response.status(404).json({ error: "No such route", code: "NOT_FOUND" });
}

/**
 * Open reports, every one the queue would show, and section proposals
 * waiting: counted, never read.
 */
async function readAdminCounts(response: Response, identity: Identity): Promise<void> {
  const role = await roleOf(identity);
  if (role === null) {
    response.status(403).json({ error: "Not yours", code: "NOT_YOURS" });
    return;
  }
  // The same queues the owner's summary push counts (src/queueCounts.ts); `total` and `role` since 11.12.2026.
  const counts = await queueCounts();
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({ ...counts, total: queueTotal(counts), role });
}

// ---------------------------------------------------------------- pushes, search waits, feed top (11.12.2026)

/** `/lists/push/token`: a device's token, as the app has it; Android only (src/pushTokens.ts). */
async function routePushToken(method: string, rest: string[], body: unknown, response: Response, identity: Identity): Promise<void> {
  if (rest.length !== 1 || rest[0] !== "token") return void response.status(404).json({ error: "No such route", code: "NOT_FOUND" });
  const platform = platformOf(response);
  if (!(platform === "android" || (platform === null && isDemoEmulator()))) {
    return void response.status(403).json({ error: "Pushes are for the Android app", code: "ANDROID_ONLY" });
  }
  if (method === "PUT") {
    const registration = readRegistration(body);
    if ("invalid" in registration) return void response.status(400).json({ error: "That is not a device's token", code: "INVALID", detail: registration.invalid });
    // Admin is the owner's channel alone: anybody else's device never has it on, whatever it says.
    const owner = isModerator(identity);
    await registerPushToken(identity.uid, { ...registration, channels: { ...registration.channels, admin: owner && registration.channels.admin } });
    response.setHeader("Cache-Control", "no-store");
    return void response.status(200).json({ ok: true, admin: owner });
  }
  if (method === "DELETE") {
    const token = readTokenOnly(body);
    if (token === null) return void response.status(400).json({ error: "That is not a device's token", code: "INVALID", detail: "token" });
    await forgetPushToken(identity.uid, token);
    return void response.status(204).send();
  }
  response.status(405).json({ error: "Use PUT or DELETE" });
}

/**
 * `/lists/search/notify`: "Notify me when it's made" (src/searchWaits.ts). Anybody in the Android app,
 * a guest too; on the website only a signed-in person, since the site tells them on their own account.
 */
async function routeSearchWait(method: string, rest: string[], body: unknown, response: Response, identity: Identity): Promise<void> {
  response.setHeader("Cache-Control", "no-store");
  const nowMs = Date.now();
  if (rest.length === 0 && method === "GET") return void response.status(200).json(await ownWaits(identity.uid, nowMs));
  if (rest.length === 2 && rest[1] === "seen" && method === "POST") {
    return void response.status((await seenWait(identity.uid, rest[0])) ? 204 : 404).send();
  }
  if (rest.length !== 0) return void response.status(404).json({ error: "No such route", code: "NOT_FOUND" });
  const asked = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  if (method === "POST") {
    if (identity.isAnonymous && platformOf(response) !== "android") {
      return void response.status(403).json({ error: "Sign in to be notified", code: "SIGN_IN_FIRST" });
    }
    const answer = await startWait(identity.uid, asked.q, langOf(asked.lang) ?? "en", nowMs);
    if ("refused" in answer) {
      return void (answer.refused === "q"
        ? response.status(400).json({ error: "That search is not kept", code: "INVALID", detail: "q" })
        : response.status(429).json({ error: "You wait for enough searches", code: "TOO_MANY_WAITS" }));
    }
    return void response.status(200).json(answer);
  }
  if (method === "DELETE") return void response.status((await cancelWait(identity.uid, asked.q)) ? 204 : 404).send();
  response.status(405).json({ error: "Use GET, POST or DELETE" });
}

/** Whether a list is published and in the feed: what a push may open and the feed's top may hold. */
async function shownList(listId: string): Promise<{ title: string; category: string | null; offHome: boolean } | null> {
  const doc = await getFirestore().collection(PUBLISHED).doc(listId).get();
  if (!doc.exists) return null;
  const data = doc.data() as StoredList;
  return inFeeds(data) ? { title: String(data.title ?? ""), category: typeof data.category === "string" ? data.category : null, offHome: data.offHome === true } : null;
}

/** A person as the owner's push form shows them: no address, and how many of their phones would take it. */
async function pushPerson(person: Pick<Person, "uid" | "name" | "photoUrl">) {
  return { uid: person.uid, name: person.name, photoUrl: person.photoUrl, phones: (await devicesFor({ type: "personal", uid: person.uid })).length };
}

/**
 * `/lists/admin/push` (the owner's alone, checked by `routeAdmin`): `GET people?q=|uid=` finds a person,
 * `GET preview?to=&uid=&lang=` counts the phones, `POST` sends (src/ownerPush.ts), `GET history` lists the last twenty.
 */
async function routeOwnerPush(
  method: string,
  rest: string[],
  query: Record<string, unknown>,
  body: unknown,
  response: Response,
  identity: Identity,
): Promise<void> {
  response.setHeader("Cache-Control", "no-store");
  const [first = ""] = rest;
  if (method === "GET" && first === "people" && rest.length === 1) {
    if (isPushUid(query.uid)) {
      let person: Person | null = null;
      try {
        const user = await getAuth().getUser(query.uid);
        person = { uid: user.uid, name: user.displayName ?? "", email: "", photoUrl: user.photoURL ?? null };
      } catch (error) {
        if ((error as { code?: unknown } | null)?.code !== "auth/user-not-found") throw error;
      }
      return void response.status(200).json({ people: person === null ? [] : [await pushPerson(person)] });
    }
    const found = matchPeople(await peopleIndex.get(loadPeople), query.q);
    return void response.status(200).json({ people: await Promise.all(found.map(pushPerson)) });
  }
  if (method === "GET" && first === "preview" && rest.length === 1) {
    if (!isRecipient(query.to)) return void response.status(400).json({ error: "To whom?", code: "INVALID", detail: "to" });
    const uid = query.to === "person" ? (isPushUid(query.uid) ? query.uid : null) : null;
    if (query.to === "person" && uid === null) return void response.status(400).json({ error: "Which person?", code: "INVALID", detail: "uid" });
    const lang = query.to === "everyone" && typeof query.lang === "string" && query.lang !== "" ? langOf(query.lang) : null;
    if (query.to === "everyone" && typeof query.lang === "string" && query.lang !== "" && lang === null) {
      return void response.status(400).json({ error: "Which language?", code: "INVALID", detail: "lang" });
    }
    return void response.status(200).json(await previewOwnerPush(identity.uid, { to: query.to, uid, lang }, Date.now()));
  }
  if (method === "GET" && first === "history" && rest.length === 1) {
    const names = new Map<string, string | null>();
    const nameOf = async (uid: string) => {
      if (!names.has(uid)) names.set(uid, await getAuth().getUser(uid).then((user) => user.displayName ?? null, () => null));
      return names.get(uid)!;
    };
    return void response.status(200).json({ sends: await readPushHistory(nameOf) });
  }
  if (method === "POST" && rest.length === 0) {
    const asked = readOwnerPush(body);
    if ("invalid" in asked) return void response.status(400).json({ error: "Not a push that can go", code: "INVALID", detail: asked.invalid });
    const answer = await sendOwnerPush(identity.uid, asked, Date.now(), { send: await realPushSender(), listShown: async (id) => (await shownList(id)) !== null });
    return void response.status(answer.status).json(answer.body);
  }
  response.status(404).json({ error: "No such route", code: "NOT_FOUND" });
}

/**
 * `/lists/admin/search-waits` (the owner's alone): `GET preview?q=a&q=b` counts the people waiting and
 * their phones, `POST` tells them a list is made (src/searchWaits.ts).
 */
async function routeSearchNotice(
  method: string,
  rest: string[],
  query: Record<string, unknown>,
  body: unknown,
  response: Response,
  identity: Identity,
): Promise<void> {
  response.setHeader("Cache-Control", "no-store");
  if (method === "GET" && rest.length === 1 && rest[0] === "preview") {
    const asked = (Array.isArray(query.q) ? query.q : [query.q]).map((one) => waitKeyOf(one));
    if (asked.length === 0 || asked.includes(null)) return void response.status(400).json({ error: "Which searches?", code: "INVALID", detail: "q" });
    return void response.status(200).json(await previewSearchNotice([...new Set(asked as string[])], Date.now()));
  }
  if (method === "POST" && rest.length === 0) {
    const notice = readSearchNotice(body);
    if ("invalid" in notice) return void response.status(400).json({ error: "Not a notice that can go", code: "INVALID", detail: notice.invalid });
    const answer = await sendSearchNotice(identity.uid, notice, Date.now(), { send: await realPushSender(), shownList });
    return void response.status(answer.status).json(answer.body);
  }
  response.status(404).json({ error: "No such route", code: "NOT_FOUND" });
}

/** `GET /lists/admin/feed-top`: the owner's choice, each list as the admin shows it, or `gone`. */
async function readFeedTopAdmin(response: Response, identity: Identity): Promise<void> {
  const db = getFirestore();
  const stored = await db.doc(FEED_TOP).get();
  const entries = storedFeedTop(stored.data());
  const docs = entries.length === 0 ? [] : await db.getAll(...entries.map((entry) => db.collection(PUBLISHED).doc(entry.id)));
  const nowMs = Date.now();
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({
    max: FEED_TOP_MAX,
    lists: entries.map((entry, index) => {
      const doc = docs[index]!;
      const data = doc.exists ? (doc.data() as StoredList) : null;
      return {
        id: entry.id,
        untilMs: entry.untilMs,
        active: entry.untilMs === null || entry.untilMs > nowMs,
        shown: data !== null && inFeeds(data) && data.offHome !== true,
        list: data === null ? null : toSummary(doc.id, data, identity),
        marks: data === null ? null : staffMarksOf(data),
      };
    }),
    updatedAtMs: stored.get("updatedAtMs") ?? null,
  });
}

/** `PUT /lists/admin/feed-top`: the whole choice at once, in its order; only lists in the feed join it. */
async function saveFeedTopAdmin(response: Response, identity: Identity, body: unknown): Promise<void> {
  const nowMs = Date.now();
  const entries = readFeedTopBody(body, nowMs);
  if ("invalid" in entries) {
    return void (entries.invalid === "too_many"
      ? response.status(409).json({ error: "Three at most. Unpin one first.", code: "FEED_TOP_FULL", max: FEED_TOP_MAX })
      : response.status(400).json({ error: "Not a choice that can be kept", code: "INVALID", detail: entries.invalid }));
  }
  const db = getFirestore();
  const ref = db.doc(FEED_TOP);
  const before = storedFeedTop((await ref.get()).data());
  const kept = new Set(before.map((entry) => entry.id));
  // A list already chosen may stay while out of the feed (it shows again once back); a new one must be in it.
  for (const entry of entries) {
    const shown = kept.has(entry.id) ? null : await shownList(entry.id);
    if (!kept.has(entry.id) && shown === null) {
      return void response.status(409).json({ error: "Only an approved public list can be pinned", code: "NOT_SHOWN", detail: entry.id });
    }
    if (shown?.offHome === true) {
      return void response.status(409).json({ error: "A list kept off the home page cannot be pinned", code: "OFF_HOME", detail: entry.id });
    }
  }
  const batch = db.batch();
  batch.set(ref, { lists: entries, updatedAtMs: nowMs, updatedBy: identity.uid });
  batch.set(db.collection("auditLog").doc(), {
    ...auditEntry(identity.uid, "owner", "feed.top", FEED_TOP, { lists: before }, { lists: entries }),
    at: FieldValue.serverTimestamp(),
  });
  await batch.commit();
  forgetFeedTop();
  return await readFeedTopAdmin(response, identity);
}

/** `/lists/admin/updates`: the Updates waiting for staff, the longest waiting first (src/updateReview.ts). */
const UPDATES_PATH = "updates";
/** Read at once: a queue longer than this is shown by its oldest. */
const UPDATES_READ = 300;

/** Staff only; null after answering 403. */
async function staffRole(response: Response, identity: Identity): Promise<"owner" | "moderator" | null> {
  const role = await roleOf(identity);
  if (role === null) response.status(403).json({ error: "Not yours", code: "NOT_YOURS" });
  return role;
}

/** Epoch ms of a waiting Update's arrival; 0 while the server's time is not yet read back. */
function submittedAtMs(pending: PendingUpdate): number {
  return pending.submittedAt?.toMillis?.() ?? 0;
}

/**
 * The queue: one row per list, its card as everybody sees it (`before`) and as the waiting Update
 * would show it (`after`), why it waits, and who sent it (the owner alone is told on a list without a name).
 */
async function readHeldUpdates(response: Response, identity: Identity): Promise<void> {
  const role = await staffRole(response, identity);
  if (role === null) return;
  const db = getFirestore();
  const waiting = await db.collection(PENDING_UPDATES).orderBy("submittedAt", "asc").limit(UPDATES_READ).get();
  const pending = waiting.docs.map((doc) => readPendingUpdate(doc.data())).filter((one): one is PendingUpdate => one !== null);
  const lists = pending.length === 0 ? [] : await db.getAll(...pending.map((one) => db.collection(PUBLISHED).doc(one.listId)));
  const byId = new Map(lists.filter((doc) => doc.exists).map((doc) => [doc.id, doc.data() as StoredList]));
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({
    updates: pending.flatMap((one) => {
      const approved = byId.get(one.listId);
      if (!approved) return [];
      // The collage is drawn from the list as it is, so the waiting card shows its pictures instead.
      const { collageUrl: _collage, ...after } = toSummary(one.listId, asAuthorSees(approved, one), identity);
      return [{
        id: one.listId,
        revision: one.revision,
        submittedAt: submittedAtMs(one),
        why: one.why,
        before: toSummary(one.listId, approved, identity),
        after,
        publishedBy: publishedByFor(approved, role === "owner"),
      }];
    }),
  });
}

/** One waiting Update beside the list: both read whole. 404 when the list or its waiting Update is gone. */
async function readHeldUpdate(response: Response, identity: Identity, listId: string): Promise<void> {
  const role = await staffRole(response, identity);
  if (role === null) return;
  const db = getFirestore();
  const [listDoc, pendingDoc] = await db.getAll(db.collection(PUBLISHED).doc(listId), db.collection(PENDING_UPDATES).doc(listId));
  const pending = pendingDoc!.exists ? readPendingUpdate(pendingDoc!.data()) : null;
  if (!listDoc!.exists || pending === null) {
    response.status(404).json({ error: "No Update waits for this list", code: "NOT_FOUND" });
    return;
  }
  const approved = listDoc!.data() as StoredList;
  const { collageUrl: _collage, ...after } = detailOf(listId, asAuthorSees(approved, pending), identity, null);
  const notes = approved.cardNotes ? await listNotesNow(listId) : NO_LIST_NOTES;
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({
    id: listId,
    revision: pending.revision,
    submittedAt: submittedAtMs(pending),
    why: pending.why,
    before: detailOf(listId, approved, identity, null),
    after,
    notes: { before: textsFor(notes.shown), after: textsForStaff(notes) },
    publishedBy: publishedByFor(approved, role === "owner"),
  });
}

/** `revision` in a decision's body: the waiting Update the moderator looked at. Absent: whichever waits. */
function decidedRevision(body: unknown): number | null | "invalid" {
  const value = (body as { revision?: unknown } | null)?.revision;
  if (value === undefined || value === null) return null;
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : "invalid";
}

type Decided = { kind: "gone" } | { kind: "none" } | { kind: "changed"; revision: number } | { kind: "done"; current: StoredList; pending: PendingUpdate; revision: number };

function answerUndecided(response: Response, decided: Exclude<Decided, { kind: "done" }>): void {
  if (decided.kind === "gone") response.status(404).json({ error: "No such list", code: "NOT_FOUND" });
  else if (decided.kind === "changed") response.status(409).json({ error: "Its author sent a newer Update. Look at it again.", code: "UPDATE_CHANGED", revision: decided.revision });
  // Decided already, by this click or another: nothing waits, nothing is done.
  else response.status(204).send();
}

/**
 * Approves the waiting Update: it becomes the list everybody sees, and what an Update leaves for after its
 * answer follows (credits, retiring the copies it no longer shows, warming its new ones). Staff; a second
 * click finds nothing waiting and does nothing; a newer Update than the one looked at answers 409.
 */
async function approveUpdate(response: Response, identity: Identity, listId: string, body: unknown): Promise<void> {
  const role = await staffRole(response, identity);
  if (role === null) return;
  const looked = decidedRevision(body);
  if (looked === "invalid") return void response.status(400).json({ error: "Which Update?", code: "INVALID", detail: "revision" });
  const db = getFirestore();
  const listRef = db.collection(PUBLISHED).doc(listId);
  const pendingRef = db.collection(PENDING_UPDATES).doc(listId);
  const decided = await db.runTransaction(async (transaction): Promise<Decided> => {
    const [listDoc, pendingDoc] = await transaction.getAll(listRef, pendingRef);
    if (!listDoc!.exists) return { kind: "gone" };
    const pending = pendingDoc!.exists ? readPendingUpdate(pendingDoc!.data()) : null;
    if (pending === null) return { kind: "none" };
    if (looked !== null && looked !== pending.revision) return { kind: "changed", revision: pending.revision };
    const current = listDoc!.data() as StoredList;
    const notes = current.cardNotes ? await readListNotes(transaction, listId) : NO_LIST_NOTES;
    // The place the Update asks for, unless staff decided it away meanwhile: then the list stays where it is.
    const askedTopic = typeof pending.list.topicId === "string" && pending.list.topicId !== current.topicId ? pending.list.topicId : null;
    const askedSection = typeof pending.list.proposedSection === "string" && pending.list.proposedSection !== current.proposedSection ? pending.list.proposedSection : null;
    const [topicNow, sectionNow] = await Promise.all([
      askedTopic === null ? Promise.resolve(undefined) : transaction.get(db.collection(TOPICS).doc(askedTopic)).then((doc) => (doc.exists ? doc.data() : null)),
      askedSection === null ? Promise.resolve(undefined) : transaction.get(db.collection(SECTIONS).doc(askedSection)).then((doc) => (doc.exists ? doc.data() : null)),
    ]);
    const write = approvalWrite(current as unknown as Record<string, unknown>, pending, placeGoneSince(topicNow, sectionNow));
    delete write.collageBytes;
    Object.assign(write, { collageVersion: collageVersionForWrite(current) }, await selectedByteFields(current, write));
    // The topics' counts follow the list now; a topic removed meanwhile has no count to move.
    const topicBefore = current.topicId ?? null;
    const topicAfter = typeof write.topicId === "string" ? write.topicId : null;
    const moves = topicBefore === topicAfter ? [] : [[topicBefore, -1], [topicAfter, 1]].filter((one): one is [string, number] => one[0] !== null);
    const topics = moves.length === 0 ? [] : await transaction.getAll(...moves.map(([id]) => db.collection(TOPICS).doc(id)));
    topics.forEach((topic, at) => {
      if (topic.exists) transaction.update(topic.ref, { listCount: FieldValue.increment(moves[at]![1]) });
    });
    // Its texts go out with it: those its author has not closed since (they left the waiting ones at once).
    const notesNext = nextListNotes(notes, { show: notes.show, hidden: notes.hidden, shown: notes.waiting ?? [], waiting: null });
    writeListNotes(transaction, listId, current.authorUid, notes, notesNext);
    const cardNotes = notesOnList(notesNext);
    if (cardNotes !== undefined) write.cardNotes = cardNotes;
    mergePublished(transaction, listRef, write);
    transaction.delete(pendingRef);
    auditInTransaction(transaction, auditEntry(identity.uid, role, "list.update_approve", `${PUBLISHED}/${listId}`, { revision: revisionOf(current) }, { revision: write.revision as number }));
    return { kind: "done", current, pending, revision: write.revision as number };
  });
  if (decided.kind !== "done") return answerUndecided(response, decided);

  // What an Update leaves for after its answer, now that readers see it (as in `publish`).
  const { current, pending, revision } = decided;
  const shown = asAuthorSees(current, pending);
  const job: PublishAfterJob = {
    listId,
    revision,
    keep: shownNamesOf(listId, shown),
    previous: shownNamesOf(listId, current),
    credits: { anonymous: shown.anonymous === true, authorUid: shown.authorUid, authorName: shown.authorName },
  };
  const cardsBefore = new Set(warmPathsOf(imagesOf(current)));
  const previewsBefore = new Set(warmPathsOf(current.previewImages ?? []));
  const after: Promise<unknown>[] = [
    queuePublishAfter(job).then((queued) => (queued ? undefined : doPublishAfter(job, {
      readList: async () => ({ revision, names: [] }),
      syncCredits: (id, anonymous, authorUid, authorName) => syncCredits(id, anonymous, authorUid, authorName),
      retire: (id, keeping, candidates) => retireUnusedPublished(id, keeping, candidates),
    }))),
    queuePictureWarm({
      listId,
      revision,
      cards: warmPathsOf(imagesOf(shown)).filter((path) => !cardsBefore.has(path)),
      previews: warmPathsOf(shown.previewImages ?? []).filter((path) => !previewsBefore.has(path)),
      // Staff approve it: the author's language is not known here.
      linkLanguages: linkLanguagesOf(undefined),
    }),
  ];
  const failed = (await Promise.allSettled(after)).find((one): one is PromiseRejectedResult => one.status === "rejected");
  if (failed) throw failed.reason;
  response.status(204).send();
}

/**
 * Refuses the waiting Update: it is dropped, the list stays as everybody saw it, and its author is told
 * `reason` (1-500 characters) on the list until they publish again. Their board stays theirs. The copies only
 * the waiting Update showed are retired. Staff; a second click does nothing; a newer Update answers 409.
 */
async function refuseUpdate(response: Response, identity: Identity, listId: string, body: unknown): Promise<void> {
  const role = await staffRole(response, identity);
  if (role === null) return;
  const reason = refusalReason(body);
  if (reason === null) return void response.status(400).json({ error: "Say why, in at most 500 characters", code: "INVALID", detail: "reason" });
  const looked = decidedRevision(body);
  if (looked === "invalid") return void response.status(400).json({ error: "Which Update?", code: "INVALID", detail: "revision" });
  const db = getFirestore();
  const listRef = db.collection(PUBLISHED).doc(listId);
  const pendingRef = db.collection(PENDING_UPDATES).doc(listId);
  const decided = await db.runTransaction(async (transaction): Promise<Decided> => {
    const [listDoc, pendingDoc] = await transaction.getAll(listRef, pendingRef);
    if (!listDoc!.exists) return { kind: "gone" };
    const pending = pendingDoc!.exists ? readPendingUpdate(pendingDoc!.data()) : null;
    if (pending === null) return { kind: "none" };
    if (looked !== null && looked !== pending.revision) return { kind: "changed", revision: pending.revision };
    const current = listDoc!.data() as StoredList;
    const notes = current.cardNotes ? await readListNotes(transaction, listId) : NO_LIST_NOTES;
    const notesNext = nextListNotes(notes, { ...notes, waiting: null });
    writeListNotes(transaction, listId, current.authorUid, notes, notesNext);
    transaction.delete(pendingRef);
    transaction.set(listRef, { ...(current.cardNotes ? { cardNotes: notesOnList(notesNext) } : {}), pendingUpdate: FieldValue.delete(), updateRefused: { reason, at: Date.now(), revision: pending.revision } }, { merge: true });
    auditInTransaction(transaction, auditEntry(identity.uid, role, "list.update_refuse", `${PUBLISHED}/${listId}`, { revision: pending.revision }, { reason }));
    return { kind: "done", current, pending, revision: revisionOf(current) };
  });
  if (decided.kind !== "done") return answerUndecided(response, decided);
  await retireUnusedPublished(listId, shownNamesOf(listId, decided.current), shownNamesOf(listId, decided.pending.list as { items?: unknown[] }));
  response.status(204).send();
}

/** The queue of lists waiting for approval (26.11.2026): staff, the longest waiting first. */
const APPROVALS_PATH = "approvals";
/** Read at once: a queue longer than this is shown by its oldest. */
const APPROVALS_READ = 300;

async function readApprovals(response: Response, identity: Identity): Promise<void> {
  const role = await roleOf(identity);
  if (role === null) {
    response.status(403).json({ error: "Not yours", code: "NOT_YOURS" });
    return;
  }
  // One field, so no composite index: ordered here.
  const waiting = await getFirestore().collection(PUBLISHED).where("awaitingApproval", "==", true).limit(APPROVALS_READ).get();
  const publishedAtMs = (doc: FirebaseFirestore.QueryDocumentSnapshot) => (doc.get("publishedAt") as Timestamp | undefined)?.toMillis?.() ?? 0;
  const docs = [...waiting.docs].sort((left, right) => publishedAtMs(left) - publishedAtMs(right) || left.id.localeCompare(right.id));
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({
    lists: docs.map((doc) => {
      const data = doc.data() as StoredList;
      return {
        ...toSummary(doc.id, data, identity),
        publishedAt: publishedAtMs(doc),
        underReview: data.underReview === true,
        publishedBy: publishedByFor(data, role === "owner"),
        noteCards: data.cardNotes?.cards.length ?? 0,
        // The words of an adult topic the server found, a hint for «Approve, not for the home page» (17.12.2026).
        hint: adultHintOf(hintTextsOf(data)),
        offHome: data.offHome === true,
      };
    }),
  });
}

/**
 * Lets a list waiting for approval into the feed. Staff; a list that waits no more is answered the same
 * way, so a second click does nothing. Taking one down instead is `POST /lists/{id}/takedown`.
 */
async function approveList(response: Response, identity: Identity, listId: string, body: unknown = null): Promise<void> {
  const role = await roleOf(identity);
  if (role === null) {
    response.status(403).json({ error: "Not yours", code: "NOT_YOURS" });
    return;
  }
  // «Approve, not for the home page» (17.12.2026): `{offHome: true}` approves and keeps it off the home page at once.
  const sent = (body as { offHome?: unknown } | null)?.offHome;
  if (sent !== undefined && typeof sent !== "boolean") return void response.status(400).json({ error: "Not a mark", code: "INVALID", detail: "offHome" });
  const offHome = sent === true;
  const db = getFirestore();
  const ref = db.collection(PUBLISHED).doc(listId);
  const found = await db.runTransaction(async (transaction) => {
    const doc = await transaction.get(ref);
    if (!doc.exists) return false;
    const data = doc.data() as StoredList;
    // Kept off, it is no Staff pick: its key leaves that group at once, as `saveMarks` does.
    const keepOff =
      offHome && data.offHome !== true
        ? {
            offHome: true,
            staffPick: FieldValue.delete(),
            popularKey: popularKeyOf(typeof data.popularScore === "number" ? data.popularScore : scoreOfKey(data.popularKey), { ...data, offHome: true, staffPick: false }, data.publishedAt?.toMillis?.() ?? 0),
          }
        : {};
    if (!awaitsApproval(data)) {
      // Approved already: the second button still keeps it off the home page.
      if (Object.keys(keepOff).length > 0) {
        transaction.update(ref, keepOff);
        auditInTransaction(transaction, auditEntry(identity.uid, role, "list.mark", `${PUBLISHED}/${listId}`, { offHome: false }, { offHome: true }));
      }
      return true;
    }
    transaction.update(ref, { awaitingApproval: FieldValue.delete(), approvedAt: FieldValue.serverTimestamp(), approvedBy: identity.uid, ...keepOff });
    auditInTransaction(transaction, auditEntry(identity.uid, role, "list.approve", `${PUBLISHED}/${listId}`, { awaitingApproval: true }, { awaitingApproval: false, ...(offHome ? { offHome: true } : {}) }));
    return true;
  });
  if (!found) {
    response.status(404).json({ error: "No such list", code: "NOT_FOUND" });
    return;
  }
  response.status(204).send();
}

/**
 * Searches nothing answered: a client says so once it has asked everywhere
 * (sections, topics, lists), and staff read the most asked. Only the words
 * are kept, never who typed them.
 */
async function routeSearchMisses(method: string, body: unknown, response: Response, identity: Identity): Promise<void> {
  if (method === "POST") {
    // As the search statistics: nothing that looks like an e-mail address or a phone number (PX12).
    const asked = (body as { q?: unknown } | null)?.q;
    const miss = countableSearch(asked) === null ? null : missOf(asked);
    if (miss !== null) {
      await getFirestore()
        .collection(SEARCH_MISSES)
        .doc(createHash("sha256").update(miss).digest("hex"))
        .set({ q: miss, count: FieldValue.increment(1), lastAt: FieldValue.serverTimestamp() }, { merge: true });
    }
    response.status(204).send();
    return;
  }
  if (method === "GET") {
    if (!(await isModeratorNow(identity))) {
      response.status(403).json({ error: "Not yours", code: "NOT_YOURS" });
      return;
    }
    const db = getFirestore();
    const [snapshot, waiting] = await Promise.all([db.collection(SEARCH_MISSES).orderBy("count", "desc").limit(100).get(), waitingBySearch(Date.now())]);
    // A search people wait for is listed however rarely it was typed.
    const listed = new Set(snapshot.docs.map((doc) => doc.get("q")));
    const unlisted = [...waiting.keys()].filter((q) => !listed.has(q));
    const extra = unlisted.length === 0 ? [] : (await db.getAll(...unlisted.map((q) => db.collection(SEARCH_MISSES).doc(createHash("sha256").update(q).digest("hex"))))).filter((doc) => doc.exists);
    response.setHeader("Cache-Control", "no-store");
    // `waiting`: how many people asked to be told (src/searchWaits.ts), nobody named; `notified*` once they were.
    response.status(200).json({
      misses: [...snapshot.docs, ...extra].map((doc) => ({
        q: doc.get("q"),
        count: doc.get("count") ?? 0,
        lastAt: doc.get("lastAt")?.toMillis() ?? 0,
        waiting: waiting.get(doc.get("q")) ?? 0,
        ...(typeof doc.get("notifiedAtMs") === "number"
          ? { notifiedAtMs: doc.get("notifiedAtMs"), notifiedListId: doc.get("notifiedListId") ?? null, notifiedListTitle: doc.get("notifiedListTitle") ?? null }
          : {}),
      })),
    });
    return;
  }
  response.status(404).json({ error: "No such route", code: "NOT_FOUND" });
}

/**
 * The house's lists (src/editorial.ts), for the owner and the moderators:
 * list them, publish one, replace one, translate one, take one down. A published one is read, ranked and found
 * like any other list.
 */
async function routeEditorial(
  method: string,
  rest: string[],
  query: Record<string, unknown>,
  body: unknown,
  response: Response,
  identity: Identity,
): Promise<void> {
  const access = decideEditorialAccess(await roleOf(identity));
  if (!access.ok) {
    response.status(403).json({ error: "Not yours", code: "NOT_YOURS" });
    return;
  }
  const house = editorialByline(access.speaker);
  const [id = "", extra = ""] = rest;
  if (extra === "") {
    if (method === "GET" && id === "") return await readEditorialLists(response, identity, typeof query.after === "string" ? query.after : null);
    if (method === "POST" && id === "") return await publish(response, identity, body, null, house);
    if (method === "PUT" && id !== "") return await publish(response, identity, body, id, house);
    if (method === "DELETE" && id !== "") return await unpublish(response, identity, id, house);
  }
  if (extra === TRANSLATIONS_PATH && method === "PUT" && id !== "" && rest.length === 2) {
    return await putTranslations(response, identity, id, body, access.speaker);
  }
  if (extra === COVER_PATH && method === "PUT" && id !== "" && rest.length === 2) {
    return await putStaffCover(response, identity, id, body, access.speaker);
  }
  if (extra === TIERS_PATH && method === "PUT" && id !== "" && rest.length === 2) {
    return await putHouseTiers(response, identity, id, body, access.speaker);
  }
  response.status(404).json({ error: "No such route", code: "NOT_FOUND" });
}

/**
 * Replaces a list's translations whole, keeping only what the list shows, and gives its title's names to
 * search at once. A house list's are the house's writing. A person's list's (17.12.2026: Danylo through
 * Marketing) are staff's beside it, in English too: they move the revision but neither the content revision
 * nor `updatedAt`, so the author's next Update is not refused and the list does not rise in the feed.
 * `language` beside them marks what the list itself is written in; not sent, the mark stays as it was.
 */
async function putTranslations(response: Response, identity: Identity, id: string, body: unknown, speaker: StaffRole): Promise<void> {
  const db = getFirestore();
  const ref = db.collection(PUBLISHED).doc(id);
  const raw = (body as { translations?: unknown } | null)?.translations;
  const marked = readListLanguage((body as { language?: unknown } | null)?.language);
  if (!marked.ok) return void response.status(400).json({ error: "Translations not as expected", code: "INVALID", detail: "language" });
  const { language } = marked;
  const outcome = await db.runTransaction(async (transaction) => {
    const doc = await transaction.get(ref);
    if (!doc.exists) return null;
    const house = doc.get("authorUid") === EDITORIAL_UID;
    const { translations: _old, ...list } = doc.data() as StoredList;
    const decision = decideTranslations({
      raw,
      strings: translatableStrings(list),
      listBytes: Buffer.byteLength(JSON.stringify(list)),
      ...(house ? {} : { locales: PERSONAL_TRANSLATION_LOCALES }),
    });
    if (!decision.ok) return decision;
    transaction.update(ref, {
      translations: decision.translations,
      ...(language === undefined ? {} : { language: language ?? FieldValue.delete() }),
      revision: revisionOf(doc.data()) + 1,
      ...(house ? { updatedAt: FieldValue.serverTimestamp(), ...contentWritten() } : keptContentRevision(doc.data())),
      ...searchAfterTranslations(list.title, titleNames(list.title, decision.translations)),
    });
    const counts = Object.fromEntries(Object.entries(decision.translations).map(([locale, entries]) => [locale, Object.keys(entries).length]));
    auditInTransaction(transaction, auditEntry(identity.uid, speaker, "list.editorial_translate", `${PUBLISHED}/${id}`, null, { title: list.title, entries: counts, dropped: decision.dropped, ...(language === undefined ? {} : { language }) }));
    return { ...decision, language: language === undefined ? list.language ?? null : language };
  });
  if (outcome === null) {
    response.status(404).json({ error: "No such list", code: "NOT_FOUND" });
    return;
  }
  if (!outcome.ok) {
    response.status(outcome.status).json({
      error: outcome.status === 413 ? "Translations too large" : "Translations not as expected",
      code: outcome.status === 413 ? "TOO_LARGE" : "INVALID",
      detail: outcome.detail,
    });
    return;
  }
  response.status(200).json({ id, translations: outcome.translations, dropped: outcome.dropped, ...(outcome.language === null ? {} : { language: outcome.language }) });
}

/**
 * `PUT /lists/editorial/{id}/tiers` (26.12.2026, `src/editorialTiers.ts`): which tier each card of a house
 * list is in, and nothing else. `updatedAt` stays, so begun rankings and games still fit the list and it
 * does not rise in the feed; the revision is the content's, so an older copy of the list cannot be saved
 * over the levels. Answers the levels it found, which sent back restore them.
 */
async function putHouseTiers(response: Response, identity: Identity, id: string, body: unknown, speaker: StaffRole): Promise<void> {
  const read = readTiersRequest(body);
  if (!read.ok) return void response.status(400).json({ error: "Levels not as expected", code: "INVALID", detail: read.detail });
  const { request } = read;
  const db = getFirestore();
  const ref = db.collection(PUBLISHED).doc(id);
  const outcome = await db.runTransaction(async (transaction) => {
    const doc = await transaction.get(ref);
    const list = doc.data() as StoredList | undefined;
    if (list === undefined) return { kind: "gone" } as const;
    if (list.authorUid !== EDITORIAL_UID) return { kind: "notHouse" } as const;
    const updatedAt = list.updatedAt?.toMillis() ?? null;
    const revision = revisionOf(list);
    const decision = decideTiers({ updatedAt, tierCount: list.tiers.length, items: list.items }, request);
    if (decision.kind === "changed") return { ...decision, updatedAt, itemCount: list.items.length, revision };
    if (decision.kind === "invalid") return decision;
    const { items, previous, tiers, changed } = decision;
    const tierCounts = tierCountsOf(list.tiers.length, items);
    const written = !request.dryRun && changed > 0;
    if (written) {
      transaction.update(ref, { items, tierCounts, revision: revision + 1, ...contentWritten() });
      auditInTransaction(transaction, auditEntry(identity.uid, speaker, "list.editorial_tiers", `${PUBLISHED}/${id}`, { tiers: previous }, { tiers }));
    }
    return { kind: "ok", answer: { id, written, changed, updatedAt, itemCount: items.length, revision: written ? revision + 1 : revision, tierCounts, previous } } as const;
  });
  switch (outcome.kind) {
    case "gone":
      return void response.status(404).json({ error: "No such list", code: "NOT_FOUND" });
    case "notHouse":
      return void response.status(409).json({ error: "Only a house list's levels are the house's", code: "NOT_HOUSE_LIST" });
    case "changed":
      return void response.status(409).json({
        error: "The list has changed since",
        code: "LIST_CHANGED",
        updatedAt: outcome.updatedAt,
        itemCount: outcome.itemCount,
        revision: outcome.revision,
      });
    case "invalid":
      return void response.status(400).json({ error: "Levels not as expected", code: "INVALID", detail: outcome.detail });
    case "ok":
      return void response.status(200).json(outcome.answer);
  }
}

/**
 * `PUT /lists/editorial/{id}/cover` (17.12.2026, Danylo through Marketing): staff give a person's list a cover,
 * a Commons picture kept as our copy in the list's folder, with its focus and credit. `{imageUrl: null}` takes it
 * off again. A cover the author chose comes first and is never replaced here; the author's later Update keeps
 * staff's while it sends none, and drops it for one of their own. Like translations it moves the revision only.
 */
async function putStaffCover(response: Response, identity: Identity, id: string, body: unknown, speaker: StaffRole): Promise<void> {
  const sent = (typeof body === "object" && body !== null && !Array.isArray(body) ? body : {}) as Record<string, unknown>;
  const invalid = (detail: string) => void response.status(400).json({ error: "Cover not as expected", code: "INVALID", detail });
  const db = getFirestore();
  const ref = db.collection(PUBLISHED).doc(id);
  const before = await ref.get();
  if (!before.exists) return void response.status(404).json({ error: "No such list", code: "NOT_FOUND" });
  if (before.get("authorUid") === EDITORIAL_UID) {
    return void response.status(409).json({ error: "A house list's cover is published with it", code: "HOUSE_LIST" });
  }
  const authorsCover = (data: StoredList | undefined) => typeof data?.coverImageUrl === "string" && data.coverImageUrl !== "" && data.coverByStaff !== true;
  const theirs = () => void response.status(409).json({ error: "The author chose a cover of their own", code: "AUTHORS_COVER" });

  if (sent.imageUrl === null) {
    const outcome = await db.runTransaction(async (transaction) => {
      const doc = await transaction.get(ref);
      const data = doc.data() as StoredList | undefined;
      if (!doc.exists) return "gone";
      if (data?.coverByStaff !== true) return "none";
      transaction.update(ref, {
        coverImageUrl: null,
        coverFocus: null,
        coverAttribution: FieldValue.delete(),
        coverByStaff: FieldValue.delete(),
        revision: revisionOf(data) + 1,
        ...keptContentRevision(data),
      });
      auditInTransaction(transaction, auditEntry(identity.uid, speaker, "list.staff_cover", `${PUBLISHED}/${id}`, { imageUrl: data.coverImageUrl }, { imageUrl: null }));
      return "removed";
    });
    if (outcome === "gone") return void response.status(404).json({ error: "No such list", code: "NOT_FOUND" });
    return void response.status(200).json({ id, coverImageUrl: null, removed: outcome === "removed" });
  }

  if (typeof sent.imageUrl !== "string") return invalid("imageUrl");
  const file = commonsFileOf(sent.imageUrl);
  const source = file === null ? null : copySourceOf(sent.imageUrl);
  if (file === null || source === null) return invalid("imageUrl: a Commons file");
  const focus = sent.coverFocus === undefined ? null : readFocus(sent.coverFocus);
  if (focus === "invalid") return invalid(`coverFocus: ${FOCUS_RANGE}`);
  if (authorsCover(before.data() as StoredList)) return theirs();
  // Its credit as an editor gives one; the file's page by default, whose author and licence Commons gives.
  const credit = await topicCredit(sent.coverAttribution ?? { link: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replace(/ /g, "_"))}` }, null);
  if (credit === undefined || credit === "cleared" || (typeof credit === "object" && "error" in credit)) {
    const reason = typeof credit === "object" && credit !== null && "error" in credit ? credit.error : "NO_LINK";
    return void response.status(400).json({ error: "That credit cannot be kept: it needs a known licence and the page it stands on", code: "BAD_ATTRIBUTION", reason });
  }

  const tools = realOutsideTools(identity.uid);
  const copied = await copyCataloguePictures(`published/${id}/`, [source], catalogueCopyTools(tools), { nameSuffix: `_p_${randomUUID()}` });
  const copy = copied.copies.get(source);
  if (copy === undefined) {
    await Promise.all(copied.saved.map((path) => tools.remove(path).catch(() => undefined)));
    return wikimediaNotReady(response, "PICTURES_NOT_COPIED", null, { imageUrls: [sent.imageUrl] });
  }
  const outcome = await removeUnlessWritten(copied.saved, (path) => tools.remove(path), async () =>
    db.runTransaction(async (transaction) => {
      const doc = await transaction.get(ref);
      const data = doc.data() as StoredList | undefined;
      if (!doc.exists || data === undefined) return null;
      if (authorsCover(data)) return "theirs" as const;
      transaction.update(ref, {
        coverImageUrl: copy,
        coverFocus: focus,
        coverAttribution: credit,
        coverByStaff: true,
        revision: revisionOf(data) + 1,
        ...keptContentRevision(data),
      });
      auditInTransaction(transaction, auditEntry(identity.uid, speaker, "list.staff_cover", `${PUBLISHED}/${id}`, { imageUrl: data.coverImageUrl ?? null }, { imageUrl: copy, from: sent.imageUrl }));
      return "written" as const;
    }).then((result) => (result === "written" ? result : null)),
  );
  if (outcome === null) {
    const now = (await ref.get()).data() as StoredList | undefined;
    if (now !== undefined && authorsCover(now)) return theirs();
    return void response.status(404).json({ error: "No such list", code: "NOT_FOUND" });
  }
  response.status(200).json({ id, coverImageUrl: copy, coverFocus: focus, coverAttribution: credit });
}

/** The house's lists, the latest change first, a page at a time. */
async function readEditorialLists(response: Response, identity: Identity, after: string | null): Promise<void> {
  const collection = getFirestore().collection(PUBLISHED);
  let ordered = collection.where("authorUid", "==", EDITORIAL_UID).orderBy("updatedAt", "desc");
  if (after) {
    const previous = await collection.doc(after).get();
    if (!previous.exists) {
      response.status(409).json({ error: "That page is gone", code: "CURSOR_GONE" });
      return;
    }
    ordered = ordered.startAfter(previous);
  }
  const snapshot = await ordered.limit(FEED_PAGE_SIZE).get();
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({
    // The shelf Marketing gives a house list in Popular, shown only (17.12.2026).
    lists: snapshot.docs.map((doc) => ({ ...toSummary(doc.id, doc.data() as StoredList, identity), houseShelf: (doc.get("houseShelf") as number | undefined) ?? null })),
    nextCursor: nextCursor(snapshot.docs.map((doc) => doc.id)),
  });
}

/** One line in the log, written by the batch that carries the change itself. */
function auditInBatch(batch: FirebaseFirestore.WriteBatch, entry: AuditEntry): void {
  batch.set(getFirestore().collection(AUDIT_LOG).doc(), { ...entry, at: FieldValue.serverTimestamp() });
}

/** One line in the log, written by the transaction that carries the change itself. */
function auditInTransaction(transaction: FirebaseFirestore.Transaction, entry: AuditEntry): void {
  transaction.set(getFirestore().collection(AUDIT_LOG).doc(), { ...entry, at: FieldValue.serverTimestamp() });
}

function cleanText(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const collapsed = value.replace(/\s+/g, " ").trim();
  return collapsed.length === 0 ? null : collapsed.slice(0, maxLength);
}

// ---------------------------------------------------------------- the Community tab: marks, list statistics, Popular (17.12.2026)
//
// Marketing's decision `_coordination/marketing-feed-curation-2026-12-17/DECISION.md` and the Designer's BRIEF v2
// `_coordination/designer-feed-admin-2026-12-17/BRIEF.md`; the contract in CONTRACT.md, «The Community tab».

const MARKS_PATH = "marks";
const KEPT_OUT_PATH = "kept-out";
const LIST_STATS_PATH = "list-stats";
const POPULAR_RUN_PATH = "popular";
const PICTURE_CHECKS_PATH = "picture-checks";
/** New shows this many of its row on top of Popular (src/freshRow.ts). */
const NEW_SHOWN = 4;
/** Read at once by the kept-out chips: each mark's lists. */
const KEPT_OUT_READ = 200;
/** A list's chart: this many days back. */
const CHART_DAYS = 90;
const LIST_STATS_PAGE = 50;
const LIST_STATS_PAGE_MAX = 500;

/** `/lists/admin/{marks|kept-out|list-stats|popular|picture-checks}`; null when the path is none of them. */
async function routeCommunityAdmin(method: string, rest: string[], query: Record<string, unknown>, body: unknown, response: Response, identity: Identity): Promise<boolean> {
  const [first, second, third] = rest;
  if (first === MARKS_PATH && method === "PUT" && rest.length === 2 && /^[A-Za-z0-9_-]{1,64}$/.test(second ?? "")) {
    await saveMarks(response, identity, second!, body);
    return true;
  }
  if (first === KEPT_OUT_PATH && method === "GET" && rest.length === 1) {
    await readKeptOut(response, identity);
    return true;
  }
  if (first === LIST_STATS_PATH && method === "GET" && rest.length === 1) {
    await readListStats(response, identity, query);
    return true;
  }
  if (first === LIST_STATS_PATH && method === "GET" && rest.length === 2 && /^[A-Za-z0-9_-]{1,64}$/.test(second ?? "")) {
    await readOneListStats(response, identity, second!, query);
    return true;
  }
  if (first === POPULAR_RUN_PATH && method === "POST" && rest.length === 2 && second === "run" && third === undefined) {
    const role = await roleOf(identity);
    if (role !== "owner") {
      response.status(403).json({ error: "Not yours", code: "NOT_YOURS", ...(role === null ? {} : { detail: "owner_only" }) });
      return true;
    }
    const run = await runPopularScore(Date.now());
    response.setHeader("Cache-Control", "no-store");
    response.status(200).json(run);
    return true;
  }
  if (first === PICTURE_CHECKS_PATH && method === "POST" && rest.length === 1) {
    if ((await staffRole(response, identity)) === null) return true;
    const urls = readCheckBody(body);
    if ("invalid" in urls) {
      response.status(400).json({ error: "Which pictures?", code: "INVALID", detail: urls.invalid });
      return true;
    }
    const checks = await checkPictures(urls);
    response.setHeader("Cache-Control", "no-store");
    response.status(200).json({ checks });
    return true;
  }
  return false;
}

/** The lists the feed's top shows now, as `feedTopFor` filters them: in the feed and not kept off the home page. */
function onTopIds(top: Parameters<typeof activeFeedTop>[0], nowMs: number, listOf: (id: string) => StoredList | undefined): string[] {
  return activeFeedTop(top, nowMs)
    .map((entry) => entry.id)
    .filter((id) => {
      const data = listOf(id);
      return data !== undefined && inFeeds(data) && data.offHome !== true;
    });
}

/** A list's row for staff: its card, its marks and score; `(withdrawn)` when it is gone. */
function staffRowOf(id: string, data: StoredList | null, identity: Identity) {
  if (data === null) return { id, title: "(withdrawn)", withdrawn: true, list: null, house: false, offNew: false, offHome: false, staffPick: false, houseShelf: null, popularScore: null, popularPlace: null, publishedAt: null };
  return {
    id,
    title: String(data.title ?? ""),
    withdrawn: false,
    list: toSummary(id, data, identity),
    ...staffMarksOf(data),
    publishedAt: data.publishedAt?.toMillis?.() ?? null,
    underReview: data.underReview === true,
    ...(awaitsApproval(data) ? { awaitingApproval: true } : {}),
  };
}

/**
 * `PUT /lists/admin/marks/{id}` `{offNew?, offHome?, staffPick?, houseShelf?}`: staff; a house list's shelf the owner's
 * alone (Marketing's number). Only what is sent changes; the list's content, revision and dates never do.
 */
async function saveMarks(response: Response, identity: Identity, listId: string, body: unknown): Promise<void> {
  const role = await staffRole(response, identity);
  if (role === null) return;
  const change = readMarkBody(body);
  if ("invalid" in change) return void response.status(400).json({ error: "Not a mark", code: "INVALID", detail: change.invalid });
  if (change.houseShelf !== undefined && role !== "owner") return void response.status(403).json({ error: "Not yours", code: "NOT_YOURS", detail: "owner_only" });
  const db = getFirestore();
  const ref = db.collection(PUBLISHED).doc(listId);
  const outcome = await db.runTransaction(async (transaction) => {
    const doc = await transaction.get(ref);
    if (!doc.exists) return { missing: true } as const;
    const data = doc.data() as StoredList;
    const after = marksAfter(data, change);
    if ("refused" in after) return after;
    const marks = after.marks;
    const before = { offNew: data.offNew === true, offHome: data.offHome === true, staffPick: data.staffPick === true, houseShelf: typeof data.houseShelf === "number" ? data.houseShelf : null };
    const kept = { ...data, offNew: marks.offNew, offHome: marks.offHome, staffPick: marks.staffPick, houseShelf: marks.houseShelf ?? undefined };
    const score = typeof data.popularScore === "number" ? data.popularScore : scoreOfKey(data.popularKey);
    const write: Record<string, unknown> = {
      offNew: marks.offNew ? true : FieldValue.delete(),
      offHome: marks.offHome ? true : FieldValue.delete(),
      staffPick: marks.staffPick ? true : FieldValue.delete(),
      houseShelf: marks.houseShelf === null ? FieldValue.delete() : marks.houseShelf,
      // A Staff pick or a shelf moves the list among its equals at once; the score waits for the night.
      popularKey: popularKeyOf(score, kept, data.publishedAt?.toMillis?.() ?? 0),
    };
    transaction.update(ref, write);
    auditInTransaction(transaction, auditEntry(identity.uid, role, "list.mark", `${PUBLISHED}/${listId}`, { ...before }, { ...marks }));
    return { data: { ...kept, popularKey: write.popularKey as string } as StoredList };
  });
  if ("missing" in outcome) return void response.status(404).json({ error: "No such list", code: "NOT_FOUND" });
  if ("refused" in outcome) {
    const why = { HOUSE_LIST: "A house list cannot be a Staff pick", NOT_HOUSE: "Only a house list has a shelf", OFF_HOME: "A list kept off the home page cannot be a Staff pick" };
    return void response.status(409).json({ error: why[outcome.refused], code: outcome.refused });
  }
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json(staffRowOf(listId, outcome.data, identity));
}

/** `GET /lists/admin/kept-out`: the lists out of New or kept off the home page, for the chips of Top of feed. Staff. */
async function readKeptOut(response: Response, identity: Identity): Promise<void> {
  if ((await staffRole(response, identity)) === null) return;
  const collection = getFirestore().collection(PUBLISHED);
  const [offNew, offHome] = await Promise.all([
    collection.where("offNew", "==", true).limit(KEPT_OUT_READ).get(),
    collection.where("offHome", "==", true).limit(KEPT_OUT_READ).get(),
  ]);
  const byId = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>();
  for (const doc of [...offHome.docs, ...offNew.docs]) byId.set(doc.id, doc);
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({
    lists: [...byId.values()]
      .map((doc) => staffRowOf(doc.id, doc.data() as StoredList, identity))
      .sort((left, right) => left.title.localeCompare(right.title) || left.id.localeCompare(right.id)),
  });
}

type StatsWho = "all" | "people" | "house";
const STATS_SORTS = ["opened", "took", "rankings", "share", "score", "change", "published", "title"] as const;
type StatsSort = (typeof STATS_SORTS)[number];
const STATS_MARKS = ["staffPick", "offNew", "offHome", "shelf", "new", "featured"] as const;
type StatsMark = (typeof STATS_MARKS)[number];

/** The place a list had on the last day up to [to] that has one. */
function placeUpTo(days: ReadonlyMap<string, DayFigures>, to: string): number | null {
  let best: { day: string; place: number } | null = null;
  for (const [day, figures] of days) {
    if (day > to || typeof figures.place !== "number") continue;
    if (best === null || day > best.day) best = { day, place: figures.place };
  }
  return best?.place ?? null;
}

/** One list's figures for a period and the one before, as the table shows them. */
function figuresRow(days: ReadonlyMap<string, DayFigures>, window: NonNullable<ReturnType<typeof windowOf>>, place: number | null) {
  const now: Sums = sumDays(days, window.from, window.to);
  const before: Sums | null = window.previous === null ? null : sumDays(days, window.previous.from, window.previous.to);
  const placeBefore = window.previous === null ? null : placeUpTo(days, window.previous.to);
  return {
    opened: now.opened,
    took: now.took,
    rankings: now.rankings,
    share: tookShare(now),
    fromNew: now.fromNew,
    fromFeatured: now.fromFeatured,
    previous: before === null ? null : { opened: before.opened, took: before.took, rankings: before.rankings, share: tookShare(before), place: placeBefore },
    // Places up are positive; `new` when it had no place before (BRIEF v2, «Change»).
    placeChange: place === null || window.previous === null ? null : placeBefore === null ? "new" : placeBefore - place,
  };
}

/**
 * `GET /lists/admin/list-stats?period=7|30|90|all` or `?from=&to=` (days, UTC), `who=all|people|house`, `section=`,
 * `mark=staffPick|offNew|offHome|shelf|new|featured`, `sort=opened|took|rankings|share|score|change|published|title`,
 * `order=desc|asc`, `offset=`, `limit=` (50, at most 500): the table, its five numbers and the period before. Staff.
 */
async function readListStats(response: Response, identity: Identity, query: Record<string, unknown>): Promise<void> {
  if ((await staffRole(response, identity)) === null) return;
  const nowMs = Date.now();
  const today = dayOf(nowMs);
  const window = windowOf(query, today);
  const who = (query.who ?? "all") as StatsWho;
  const sort = (query.sort ?? "opened") as StatsSort;
  const mark = query.mark === undefined || query.mark === "" ? null : (query.mark as StatsMark);
  const section = query.section === undefined || query.section === "" ? null : query.section;
  const order = query.order === "asc" ? 1 : -1;
  const offset = query.offset === undefined ? 0 : Number(query.offset);
  const limit = query.limit === undefined ? LIST_STATS_PAGE : Number(query.limit);
  const invalid =
    window === null ? "period" :
    !["all", "people", "house"].includes(who) ? "who" :
    !(STATS_SORTS as readonly string[]).includes(sort) ? "sort" :
    mark !== null && !(STATS_MARKS as readonly string[]).includes(mark) ? "mark" :
    section !== null && (typeof section !== "string" || !/^[a-z0-9_]{1,40}$/.test(section)) ? "section" :
    !Number.isSafeInteger(offset) || offset < 0 ? "offset" :
    !Number.isSafeInteger(limit) || limit < 1 || limit > LIST_STATS_PAGE_MAX ? "limit" : null;
  if (invalid !== null || window === null) return void response.status(400).json({ error: "Not a table that can be read", code: "INVALID", detail: invalid });

  const db = getFirestore();
  const [published, stats, top, fresh, run] = await Promise.all([
    db.collection(PUBLISHED).get(),
    db.collection(LIST_STATS).get(),
    readFeedTop(),
    freshRowDocs(),
    db.doc(POPULAR_RUN).get(),
  ]);
  const lists = new Map(published.docs.map((doc) => [doc.id, doc.data() as StoredList]));
  const featuredNow = new Set(onTopIds(top, nowMs, (id) => lists.get(id)));
  const newNow = new Set(fresh.slice(0, NEW_SHOWN).map((one) => one.doc.id));
  const daysById = new Map(stats.docs.map((doc) => [doc.id, daysOf(doc.data())]));
  const ids = new Set([...lists.keys(), ...daysById.keys()]);

  const rows = [...ids].flatMap((id) => {
    const data = lists.get(id) ?? null;
    const days = daysById.get(id) ?? new Map();
    const figures = figuresRow(days, window, shownPlace(data));
    // A withdrawn list is a row only while it has figures in the period.
    if (data === null && figures.opened + figures.took + figures.rankings === 0) return [];
    const house = data !== null && isHouse(data);
    if (who === "people" && (data === null || house)) return [];
    if (who === "house" && !house) return [];
    if (section !== null && data?.category !== section) return [];
    if (mark !== null) {
      const has = {
        staffPick: data !== null && staffPickShown(data),
        offNew: data?.offNew === true,
        offHome: data?.offHome === true,
        shelf: house && typeof data?.houseShelf === "number",
        new: newNow.has(id),
        featured: featuredNow.has(id),
      }[mark];
      if (!has) return [];
    }
    return [{ ...staffRowOf(id, data, identity), inNew: newNow.has(id), featured: featuredNow.has(id), ...figures }];
  });

  const value = (row: (typeof rows)[number]): number | string => {
    switch (sort) {
      case "title": return row.title.toLocaleLowerCase();
      case "share": return row.share ?? -1;
      case "score": return row.popularScore ?? -1;
      case "change": return typeof row.placeChange === "number" ? row.placeChange : row.placeChange === "new" ? Number.MAX_SAFE_INTEGER : Number.MIN_SAFE_INTEGER;
      case "published": return row.publishedAt ?? 0;
      default: return row[sort];
    }
  };
  rows.sort((left, right) => {
    const a = value(left);
    const b = value(right);
    return (a < b ? -1 : a > b ? 1 : 0) * order || right.opened - left.opened || left.id.localeCompare(right.id);
  });

  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({
    period: { from: window.from, to: window.to, todayIsPartial: window.to === today },
    previous: window.previous,
    summary: listStatsSummary(lists, daysById, window.from, window.to),
    previousSummary: window.previous === null ? null : listStatsSummary(lists, daysById, window.previous.from, window.previous.to),
    total: rows.length,
    lists: rows.slice(offset, offset + limit),
    nextOffset: offset + limit < rows.length ? offset + limit : null,
    score: { ranAtMs: run.get("ranAtMs") ?? null, from: run.get("from") ?? null, to: run.get("to") ?? null },
    countedFrom: run.get("countedFrom") ?? null,
  });
}

/** The five numbers above the table (BRIEF v2), for the days from [from] to [to]; all days when [from] is null. */
function listStatsSummary(lists: ReadonlyMap<string, StoredList>, daysById: ReadonlyMap<string, ReadonlyMap<string, DayFigures>>, from: string | null, to: string) {
  const inPeriod = (ms: number | undefined) => {
    if (ms === undefined) return false;
    const day = dayOf(ms);
    return (from === null || day >= from) && day <= to;
  };
  const byPeople = [...lists.entries()].filter(([, data]) => !isHouse(data) && inPeriod(data.publishedAt?.toMillis?.()));
  const wasInNew = (id: string) => [...(daysById.get(id) ?? new Map<string, DayFigures>()).entries()].some(([day, figures]) => figures.inNew === true && (from === null || day >= from) && day <= to);
  let openedPeople = 0;
  let openedHouse = 0;
  let taken = 0;
  let fromNew = 0;
  let fromFeatured = 0;
  for (const [id, days] of daysById) {
    const sums = sumDays(days, from, to);
    const data = lists.get(id);
    if (data !== undefined && isHouse(data)) openedHouse += sums.opened;
    else openedPeople += sums.opened;
    if (sums.took > 0) taken += 1;
    fromNew += sums.fromNew;
    fromFeatured += sums.fromFeatured;
  }
  return {
    publishedByPeople: byPeople.length,
    passedIntoNew: byPeople.filter(([id]) => wasInNew(id)).length,
    authors: new Set(byPeople.map(([, data]) => data.authorUid)).size,
    openedPeople,
    openedHouse,
    listsTaken: taken,
    lists: lists.size,
    openedFromNew: fromNew,
    openedFromFeatured: fromFeatured,
  };
}

/** `GET /lists/admin/list-stats/{id}` with the table's period: its figures, the period before and 90 days by day. Staff. */
async function readOneListStats(response: Response, identity: Identity, listId: string, query: Record<string, unknown>): Promise<void> {
  if ((await staffRole(response, identity)) === null) return;
  const today = dayOf(Date.now());
  const window = windowOf(query, today);
  if (window === null) return void response.status(400).json({ error: "Not a period", code: "INVALID", detail: "period" });
  const db = getFirestore();
  const [doc, stats] = await Promise.all([db.collection(PUBLISHED).doc(listId).get(), db.collection(LIST_STATS).doc(listId).get()]);
  if (!doc.exists && !stats.exists) return void response.status(404).json({ error: "No such list", code: "NOT_FOUND" });
  const data = doc.exists ? (doc.data() as StoredList) : null;
  const days = daysOf(stats.data());
  const chartFrom = addDays(today, -(CHART_DAYS - 1));
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({
    ...staffRowOf(listId, data, identity),
    period: { from: window.from, to: window.to, todayIsPartial: window.to === today },
    previousPeriod: window.previous,
    ...figuresRow(days, window, shownPlace(data)),
    days: daysFrom(chartFrom, today).map((day) => {
      const figures = days.get(day) ?? {};
      return {
        day,
        opened: figures.opened ?? 0,
        took: figures.took ?? 0,
        rankings: figures.rankings ?? 0,
        fromNew: figures.fromNew ?? 0,
        fromFeatured: figures.fromFeatured ?? 0,
        inNew: figures.inNew === true,
        featured: figures.featured === true,
        place: typeof figures.place === "number" ? figures.place : null,
        ...(figures.estimated === true ? { estimated: true } : {}),
      };
    }),
  });
}

/**
 * The daily score (src/feedMarks.ts): each list's points over the SCORE_DAYS whole days before today, its key and
 * its place among the lists the home page's Popular may show; the day's place, New and top marks in its figures;
 * once, the days before counting began, estimated. Then the order Popular reads is on (`config/popularScore.ready`).
 */
/** The fields of a list the score reads. */
const SCORE_FIELDS = ["authorUid", "items", "coverImageUrl", "previewImages", "staffPick", "houseShelf", "offHome", "publishedAt", "underReview", "awaitingApproval", "popularScore", "popularKey", "popularPlace"];

export async function runPopularScore(nowMs: number): Promise<Record<string, unknown>> {
  const db = getFirestore();
  const today = dayOf(nowMs);
  const from = addDays(today, -SCORE_DAYS);
  const to = addDays(today, -1);
  const runRef = db.doc(POPULAR_RUN);
  const [published, statsBefore, run, top, fresh] = await Promise.all([
    // Only what the score, its ties and the place need: no translations, search keys or tiers.
    db.collection(PUBLISHED).select(...SCORE_FIELDS).get(),
    db.collection(LIST_STATS).get(),
    runRef.get(),
    readFeedTop(nowMs),
    freshRowDocs(),
  ]);
  const lists = new Map(published.docs.map((doc) => [doc.id, doc.data() as StoredList]));

  // Once: the days before counting began, from the old counters, so the first scores are not all zero. Claimed
  // first, so a run by hand and the night's never both write them; given back if they could not be written.
  let backfilled = 0;
  let countedFrom: string = run.get("countedFrom") ?? "";
  const claimed =
    run.get("backfilledBefore") === undefined &&
    (await db
      .doc(POPULAR_BACKFILL)
      .create({ claimedAtMs: nowMs })
      .then(() => true, (error: { code?: unknown }) => {
        if (error.code === 6) return false;
        throw error;
      }));
  if (claimed) {
    let firstCounted = today;
    for (const doc of statsBefore.docs) {
      for (const [day, figures] of daysOf(doc.data())) if (figures.estimated !== true && day < firstCounted) firstCounted = day;
    }
    const roles = await db.collection(ROLES).where("moderator", "==", true).get();
    const team = new Set([moderatorUid.value(), EDITORIAL_UID, ...roles.docs.map((doc) => doc.id)].filter((uid) => uid !== ""));
    try {
      backfilled = await backfillEstimates(firstCounted, team, new Map([...lists].map(([id, data]) => [id, data.authorUid])));
    } catch (error) {
      await db.doc(POPULAR_BACKFILL).delete();
      throw error;
    }
    countedFrom = firstCounted;
    await runRef.set({ backfilledBefore: firstCounted, countedFrom: firstCounted }, { merge: true });
  }
  const stats = backfilled > 0 ? await db.collection(LIST_STATS).get() : statsBefore;
  const daysById = new Map(stats.docs.map((doc) => [doc.id, daysOf(doc.data())]));

  const scored = [...lists].map(([id, data]) => {
    const sums = sumDays(daysById.get(id) ?? new Map(), from, to);
    const score = scoreOf(sums);
    return { id, data, score, key: popularKeyOf(score, data, data.publishedAt?.toMillis?.() ?? 0) };
  });
  const placed = scored.filter((one) => inFeeds(one.data) && one.data.offHome !== true).sort((left, right) => (left.key < right.key ? 1 : left.key > right.key ? -1 : left.id.localeCompare(right.id)));
  const placeOf = new Map(placed.map((one, index) => [one.id, index + 1]));
  // A list kept off the home page keeps the place it would take there, shown again once the mark comes off (QA B1).
  const before = (left: { id: string; key: string }, right: { id: string; key: string }) => left.key > right.key || (left.key === right.key && left.id.localeCompare(right.id) < 0);
  for (const one of scored) {
    if (!inFeeds(one.data) || one.data.offHome !== true) continue;
    placeOf.set(one.id, placed.filter((other) => before(other, one)).length + 1);
  }
  const featured = new Set(onTopIds(top, nowMs, (id) => lists.get(id)));
  const inNew = new Set(fresh.slice(0, NEW_SHOWN).map((one) => one.doc.id));

  const writer = db.bulkWriter();
  // A list withdrawn meanwhile (NOT_FOUND) is let go; anything passing is tried again, five times at most.
  writer.onWriteError((error) => {
    if (error.code === 5) return false;
    if (error.failedAttempts < 5) return true;
    console.warn("Popular score not written", error.documentRef.path, error.message);
    return false;
  });
  let changed = 0;
  // A list that has no key yet and could not be given one would be left out of Popular: then the order stays as it was.
  let keylessFailed = 0;
  for (const one of scored) {
    const place = placeOf.get(one.id) ?? null;
    if (one.data.popularScore !== one.score || one.data.popularKey !== one.key || (one.data.popularPlace ?? null) !== place) {
      changed += 1;
      // A list withdrawn meanwhile is not written; onWriteError logs anything else.
      writer.update(db.collection(PUBLISHED).doc(one.id), { popularScore: one.score, popularPlace: place, popularKey: one.key }).catch((error: { code?: unknown }) => {
        if (error.code !== 5 && one.data.popularKey === undefined) keylessFailed += 1;
      });
    }
    const marks = placeMarks(today, inNew.has(one.id), featured.has(one.id));
    const shown = one.data.offHome === true ? null : place;
    const day = { ...(((marks?.d as Record<string, Record<string, unknown>> | undefined)?.[today]) ?? {}), ...(shown === null ? {} : { place: shown }) };
    if (Object.keys(day).length > 0) writer.set(db.collection(LIST_STATS).doc(one.id), { listId: one.id, d: { [today]: day } }, { merge: true }).catch(() => undefined);
  }
  await writer.close();
  const swept = await sweepOpeners(today);
  const ready = run.get("ready") === true || keylessFailed === 0;
  const answer = { ready, ranAtMs: nowMs, day: today, from, to, lists: scored.length, placed: placed.length, changed, keylessFailed, backfilled, countedFrom, openersSwept: swept };
  await runRef.set(answer, { merge: true });
  popularReady = { atMs: nowMs, ready };
  return answer;
}

/** The daily score, after midnight UTC so yesterday is whole (src/feedMarks.ts). */
export const scorePopular = onSchedule(
  { schedule: "20 0 * * *", timeZone: "Etc/UTC", region: "europe-west1", timeoutSeconds: 540, memory: "512MiB" },
  () => markedRun("scorePopular", async () => {
    const run = await runPopularScore(Date.now());
    console.log("Popular score", run);
  }),
);
