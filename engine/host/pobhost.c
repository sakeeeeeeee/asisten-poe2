/*
 * pobhost <pob-folder> <script.lua> [arguments...]
 *
 * Runs a Lua script inside the PoB folder with the LuaJIT that PoB's syntax
 * needs. The script receives the arguments as `...` and finds what plain Lua
 * cannot do in the global table `host`:
 *
 *   host.pobDir           the PoB folder, which is also the working directory
 *   host.scriptDir        folder of the script
 *   host.startDir         working directory the program was started in, or the folder for the report
 *   host.system           name and version of the operating system
 *   host.systemNote       tells the player that it is too old, or nil
 *   host.listdir(path)    {{name = string, isDir = boolean}...} or nil, message
 *   host.documents()      the user's Documents folder, or nil
 *   host.appdata()        the user's application data folder, or nil
 *   host.home()           the user's home folder, or nil
 *   host.clock()          seconds of real time since some fixed moment
 *   host.hideHome(text)   the text with ~ for the user's home folder
 *
 * A Lua error is printed to stderr with a traceback and gives exit code 1.
 * The script's name ends in .lua, and it is not one of PoB's own. Anything else is
 * taken for several files that a player dropped on the program's icon.
 *
 * pobhost --selftest [pob-folder]
 *
 * Finds PoB, if needed with the player's help, and runs engine/lua/selftest.lua
 * from the folder of this program. PoB has to be found here and not in Lua,
 * because on Windows Lua itself comes from the PoB folder. The result is in
 * hasil-tes.txt in the starting folder, and in the exit code: 0 passed,
 * 2 failed, 3 PoB not found, 4 nothing failed but no build of the player matched.
 *
 * pobhost [pob-folder or a file in it]
 *
 * The same for a player who double-clicks the program or drops something on its
 * icon. The report is next to the program, and the window waits for Enter.
 */
#include <ctype.h>
#include <dirent.h>
#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <time.h>
#include <unistd.h>

#include "lua.h"
#include "lauxlib.h"
#include "lualib.h"

static char *concat(const char *a, const char *b, const char *c)
{
	char *text = malloc(strlen(a) + strlen(b) + strlen(c) + 1);
	sprintf(text, "%s%s%s", a, b, c);
	return text;
}

static char *join(const char *folder, const char *name)
{
	return concat(folder, "/", name);
}

/* ---- Windows: use PoB's own lua51.dll ----------------------------------- */
#ifdef _WIN32

#include <windows.h>
#include <shlobj.h>

#define SEPARATOR '\\'
#define MODULE_SUFFIX ".dll"
#define realpath(path, buffer) _fullpath(buffer, path, 0)

/* Every Lua function this file uses, also through the macros in lua.h. */
#define LUA_FUNCTIONS(X) \
	X(luaL_checklstring) X(luaL_loadfile) X(luaL_newstate) X(luaL_openlibs) \
	X(luaL_traceback) X(lua_close) X(lua_createtable) X(lua_getfield) \
	X(lua_isnumber) X(lua_objlen) X(lua_pcall) X(lua_pushboolean) \
	X(lua_pushcclosure) X(lua_pushfstring) X(lua_pushnil) X(lua_pushnumber) \
	X(lua_pushstring) X(lua_rawseti) X(lua_setfield) X(lua_settop) \
	X(lua_tointeger) X(lua_tolstring)

#define DECLARE(name) static __typeof__(name) *p_##name;
LUA_FUNCTIONS(DECLARE)

/* Returns NULL, or what went wrong. The working directory must already be the PoB folder. */
static const char *load_lua(void)
{
	static char problem[100];
	wchar_t path[MAX_PATH + 16];
	DWORD length = GetCurrentDirectoryW(MAX_PATH, path);
	if (length == 0 || length >= MAX_PATH)
		return "the path of the PoB folder is too long";
	wcscat(path, path[length - 1] == L'\\' ? L"lua51.dll" : L"\\lua51.dll");
	/* Otherwise Windows shows its own message about a damaged file, and waits. */
	SetErrorMode(SEM_FAILCRITICALERRORS);
	HMODULE dll = LoadLibraryExW(path, NULL, LOAD_WITH_ALTERED_SEARCH_PATH);
	if (!dll) {
		sprintf(problem, "cannot load lua51.dll from the PoB folder (Windows error %lu)", GetLastError());
		return problem;
	}
#define LOAD(name) \
	if (!(p_##name = (__typeof__(p_##name))(void *)GetProcAddress(dll, #name))) \
		return "lua51.dll has no " #name;
	LUA_FUNCTIONS(LOAD)
	return NULL;
}

#define luaL_checklstring p_luaL_checklstring
#define luaL_loadfile p_luaL_loadfile
#define luaL_newstate p_luaL_newstate
#define luaL_openlibs p_luaL_openlibs
#define luaL_traceback p_luaL_traceback
#define lua_close p_lua_close
#define lua_createtable p_lua_createtable
#define lua_getfield p_lua_getfield
#define lua_isnumber p_lua_isnumber
#define lua_objlen p_lua_objlen
#define lua_pcall p_lua_pcall
#define lua_pushboolean p_lua_pushboolean
#define lua_pushcclosure p_lua_pushcclosure
#define lua_pushfstring p_lua_pushfstring
#define lua_pushnil p_lua_pushnil
#define lua_pushnumber p_lua_pushnumber
#define lua_pushstring p_lua_pushstring
#define lua_rawseti p_lua_rawseti
#define lua_setfield p_lua_setfield
#define lua_settop p_lua_settop
#define lua_tointeger p_lua_tointeger
#define lua_tolstring p_lua_tolstring

static void preload_modules(lua_State *L)
{
	(void)L; /* PoB ships lua-utf8.dll. */
}

/* Lua and C open files through the ANSI code page, which the manifest sets to UTF-8. */
static char *narrow(const wchar_t *wide)
{
	int size = WideCharToMultiByte(CP_ACP, 0, wide, -1, NULL, 0, NULL, NULL);
	char *text = malloc(size);
	WideCharToMultiByte(CP_ACP, 0, wide, -1, text, size, NULL, NULL);
	return text;
}

static char *known_folder(const KNOWNFOLDERID *id)
{
	wchar_t *wide = NULL;
	char *path = SHGetKnownFolderPath(id, 0, NULL, &wide) == S_OK ? narrow(wide) : NULL;
	CoTaskMemFree(wide);
	return path;
}

static char *documents_folder(void)
{
	return known_folder(&FOLDERID_Documents);
}

static char *appdata_folder(void)
{
	return known_folder(&FOLDERID_RoamingAppData);
}

static char *home_folder(void)
{
	return known_folder(&FOLDERID_Profile);
}

static char *program_path(void)
{
	static wchar_t path[32768];
	return GetModuleFileNameW(NULL, path, 32768) ? narrow(path) : NULL;
}

static double seconds(void)
{
	return GetTickCount64() / 1000.0;
}

/* GetVersionEx() would hide newer versions from programs that do not list them in their manifest. */
NTSYSAPI LONG NTAPI RtlGetVersion(OSVERSIONINFOW *version);

static OSVERSIONINFOW windows_version(void)
{
	OSVERSIONINFOW version = { .dwOSVersionInfoSize = sizeof version };
	RtlGetVersion(&version);
	return version;
}

static char *system_name(void)
{
	OSVERSIONINFOW version = windows_version();
	char *name = malloc(60);
	sprintf(name, "Windows %lu.%lu build %lu", version.dwMajorVersion, version.dwMinorVersion, version.dwBuildNumber);
	return name;
}

/* The code page in the manifest needs Windows 10 version 1903. */
static int is_system_too_old(void)
{
	return windows_version().dwBuildNumber < 18362;
}

static void prepare_console(void)
{
	SetConsoleOutputCP(CP_UTF8);
}

/* With QuickEdit, a click in the window stops the program until the player presses a key. It is
 * only useful for copying text. */
static void set_quick_edit(int on)
{
	HANDLE input = GetStdHandle(STD_INPUT_HANDLE);
	DWORD mode;
	if (GetConsoleMode(input, &mode)) {
		mode = on ? mode | ENABLE_QUICK_EDIT_MODE : mode & ~ENABLE_QUICK_EDIT_MODE;
		SetConsoleMode(input, mode | ENABLE_EXTENDED_FLAGS);
	}
}

/* Forgets the keys that were pressed while nothing was asked. */
static void clear_input(void)
{
	FlushConsoleInputBuffer(GetStdHandle(STD_INPUT_HANDLE));
}

/* fgets() loses accented letters that come from a Windows console. */
static int read_line(char *line, int size)
{
	HANDLE input = GetStdHandle(STD_INPUT_HANDLE);
	DWORD value;
	if (!GetConsoleMode(input, &value))
		return fgets(line, size, stdin) != NULL;
	wchar_t wide[1024];
	if (!ReadConsoleW(input, wide, 1024, &value, NULL) || value == 0)
		return 0;
	line[WideCharToMultiByte(CP_ACP, 0, wide, value, line, size - 1, NULL, NULL)] = '\0';
	return 1;
}

/* ---- Linux: LuaJIT and lua-utf8 are linked in ---------------------------- */
#else

#define SEPARATOR '/'
#define MODULE_SUFFIX ".so"

int luaopen_utf8(lua_State *L);

static const char *load_lua(void)
{
	return NULL;
}

static void preload_modules(lua_State *L)
{
	lua_getglobal(L, "package");
	lua_getfield(L, -1, "preload");
	lua_pushcfunction(L, luaopen_utf8);
	lua_setfield(L, -2, "lua-utf8");
	lua_pop(L, 2);
}

static char *home_folder(void)
{
	const char *home = getenv("HOME");
	return home ? strdup(home) : NULL;
}

static char *documents_folder(void)
{
	const char *home = getenv("HOME");
	return home ? join(home, "Documents") : NULL;
}

static char *appdata_folder(void)
{
	const char *home = getenv("HOME");
	return home ? join(home, ".config") : NULL;
}

static char *program_path(void)
{
	return realpath("/proc/self/exe", NULL);
}

static double seconds(void)
{
	struct timespec now;
	clock_gettime(CLOCK_MONOTONIC, &now);
	return now.tv_sec + now.tv_nsec / 1e9;
}

static char *system_name(void)
{
	return strdup("Linux");
}

static int is_system_too_old(void)
{
	return 0;
}

static void prepare_console(void)
{
}

static void set_quick_edit(int on)
{
	(void)on;
}

static void clear_input(void)
{
}

static int read_line(char *line, int size)
{
	return fgets(line, size, stdin) != NULL;
}

#endif

/* ---- Hiding the home folder ---------------------------------------------- */

static int is_slash(char c)
{
	return c == '/' || c == '\\';
}

/* Returns the length of the start of `text` that spells `path`, or 0. Upper and lower case and
 * both kinds of slash are the same. */
static size_t match_path(const char *text, const char *path)
{
	const char *start = text;
	while (*path) {
		if (is_slash(*path) && is_slash(*text)) {
			path += strspn(path, "/\\");
			text += strspn(text, "/\\");
		} else if (tolower((unsigned char)*path++) != tolower((unsigned char)*text++)) {
			return 0;
		}
	}
	return text - start;
}

/* Returns a copy of the text with ~ for the home folder, because that usually contains the
 * player's name. */
static char *hide_home(const char *text)
{
	char *home = home_folder();
	size_t home_length = home ? strlen(home) : 0;
	while (home_length > 0 && is_slash(home[home_length - 1]))
		home[--home_length] = '\0';

	char *copy = malloc(strlen(text) + 1), *end = copy;
	while (*text) {
		size_t length = home_length ? match_path(text, home) : 0;
		/* Lua cuts off the start of a long path, maybe inside the name: "...sé/Documents". */
		if (length == 0 && !strncmp(text, "...", 3)) {
			for (size_t i = 1; i < home_length && length == 0; i++) {
				size_t rest = match_path(text + 3, home + i);
				if (rest > 0 && is_slash(text[3 + rest]))
					length = 3 + rest;
			}
		}
		*end++ = length ? '~' : *text;
		text += length ? length : 1;
	}
	*end = '\0';
	free(home);
	return copy;
}

/* ---- The host table ------------------------------------------------------ */

/* Frees the text. Pushes nil for NULL. */
static int push_text(lua_State *L, char *text)
{
	lua_pushstring(L, text);
	free(text);
	return 1;
}

static int host_documents(lua_State *L)
{
	return push_text(L, documents_folder());
}

static int host_appdata(lua_State *L)
{
	return push_text(L, appdata_folder());
}

static int host_home(lua_State *L)
{
	return push_text(L, home_folder());
}

static int host_clock(lua_State *L)
{
	lua_pushnumber(L, seconds());
	return 1;
}

static int host_hide_home(lua_State *L)
{
	return push_text(L, hide_home(luaL_checkstring(L, 1)));
}

static int host_listdir(lua_State *L)
{
	const char *path = luaL_checkstring(L, 1);
	DIR *dir = opendir(path);
	if (!dir) {
		lua_pushnil(L);
		lua_pushfstring(L, "%s: %s", path, strerror(errno));
		return 2;
	}
	lua_newtable(L);
	for (struct dirent *entry; (entry = readdir(dir));) {
		if (!strcmp(entry->d_name, ".") || !strcmp(entry->d_name, ".."))
			continue;
		struct stat info;
		const char *full = lua_pushfstring(L, "%s/%s", path, entry->d_name);
		int is_dir = stat(full, &info) == 0 && S_ISDIR(info.st_mode);
		lua_pop(L, 1);

		lua_newtable(L);
		lua_pushstring(L, entry->d_name);
		lua_setfield(L, -2, "name");
		lua_pushboolean(L, is_dir);
		lua_setfield(L, -2, "isDir");
		lua_rawseti(L, -2, (int)lua_objlen(L, -2) + 1);
	}
	closedir(dir);
	return 1;
}

/* ---- Running a script ---------------------------------------------------- */

#define OLD_SYSTEM \
	"Windows di laptop ini terlalu lama untuk tes ini, jadi hasilnya bisa salah. Yang dibutuhkan: " \
	"Windows 10 versi 1903 (build 18362) atau lebih baru. Perbarui lewat Windows Update, lalu jalankan tes ini lagi."

static int add_traceback(lua_State *L)
{
	const char *message = lua_tostring(L, 1);
	luaL_traceback(L, L, message ? message : "error without a message", 1);
	return 1;
}

static void set_module_paths(lua_State *L)
{
	lua_getglobal(L, "package");
	lua_pushstring(L, "./lua/?.lua;./lua/?/init.lua;./?.lua");
	lua_setfield(L, -2, "path");
	lua_pushstring(L, "./lua/?" MODULE_SUFFIX ";./?" MODULE_SUFFIX);
	lua_setfield(L, -2, "cpath");
	lua_pop(L, 1);
}

static void set_host_table(lua_State *L, const char *script_dir, const char *start_dir)
{
	lua_newtable(L);
	push_text(L, getcwd(NULL, 0));
	lua_setfield(L, -2, "pobDir");
	lua_pushstring(L, script_dir);
	lua_setfield(L, -2, "scriptDir");
	lua_pushstring(L, start_dir);
	lua_setfield(L, -2, "startDir");
	push_text(L, system_name());
	lua_setfield(L, -2, "system");
	lua_pushstring(L, is_system_too_old() ? OLD_SYSTEM : NULL);
	lua_setfield(L, -2, "systemNote");
	lua_pushcfunction(L, host_listdir);
	lua_setfield(L, -2, "listdir");
	lua_pushcfunction(L, host_documents);
	lua_setfield(L, -2, "documents");
	lua_pushcfunction(L, host_appdata);
	lua_setfield(L, -2, "appdata");
	lua_pushcfunction(L, host_home);
	lua_setfield(L, -2, "home");
	lua_pushcfunction(L, host_clock);
	lua_setfield(L, -2, "clock");
	lua_pushcfunction(L, host_hide_home);
	lua_setfield(L, -2, "hideHome");
	lua_setglobal(L, "host");
}

/* Cuts the last part off a path that realpath() or the system returned. A root keeps its slash,
 * because on Windows "C:" is the current folder of that drive. */
static char *folder_of(char *path)
{
	char *end = strrchr(path, SEPARATOR);
	if (end == path || end[-1] == ':')
		end++;
	*end = '\0';
	return path;
}

/* Returns NULL and sets `problem` if it fails. The working directory must be the PoB folder. */
static lua_State *start_lua(const char **problem)
{
	*problem = load_lua();
	if (*problem)
		return NULL;
	lua_State *L = luaL_newstate();
	if (!L)
		*problem = "not enough memory for Lua";
	return L;
}

/* Returns the number that the script returned, or -1. Sets `error` to NULL or to Lua's error. */
static int run_script(lua_State *L, const char *script, const char *start_dir, int argc, char **argv, char **error)
{
	luaL_openlibs(L);
	preload_modules(L);
	set_module_paths(L);
	set_host_table(L, folder_of(strdup(script)), start_dir);

	lua_pushcfunction(L, add_traceback);
	int status = luaL_loadfile(L, script);
	if (status == 0) {
		for (int i = 0; i < argc; i++)
			lua_pushstring(L, argv[i]);
		status = lua_pcall(L, argc, 1, 1);
	}
	*error = status == 0 ? NULL : strdup(lua_tostring(L, -1));
	int result = status == 0 && lua_isnumber(L, -1) ? (int)lua_tointeger(L, -1) : -1;
	lua_close(L);
	return result;
}

/* ---- Self-test ----------------------------------------------------------- */

/* What the player has to do after a test that could not start. */
#define RUN_AGAIN "Ikuti Catatan di atas, lalu jalankan tes ini lagi."
#define SEND "Kirim laporan itu."
#define SEND_IF_POB_WORKS \
	"Ikuti Catatan di atas. Kalau Path of Building (PoE2) sendiri normal, kirim laporan itu."

static int save_report(const char *start_dir, const char *report)
{
	FILE *file = fopen(join(start_dir, "hasil-tes.txt"), "w");
	if (!file)
		return 0;
	int written = fputs(report, file) >= 0;
	return fclose(file) == 0 && written;
}

/* Shows the player what happens now. If the program dies here, the report says so. */
static void begin_step(const char *start_dir, const char *step)
{
	char report[1000];
	snprintf(report, sizeof report, "HASIL: GAGAL\n\nTes berhenti sebelum selesai, di langkah: %s\n\n"
		"Catatan\n- Jalankan tes ini lagi dan tunggu sampai muncul tulisan \"Tekan Enter untuk menutup jendela ini.\" "
		"Kalau berhenti di langkah yang sama, kirim laporan ini.\n", step);
	save_report(start_dir, report);
	printf("%s...\n", step);
	fflush(stdout);
}

/* Reports why the test could not start or stopped. selftest.lua writes all other reports. */
static void fail(const char *start_dir, const char *reason, const char *advice, const char *details, const char *next)
{
	static const char format[] =
		"HASIL: GAGAL\n\n%s\n\nCatatan\n%s%s\n\nRincian untuk pembuat program\nSistem: %s\n%s\n";
	const char *note = is_system_too_old() ? "- " OLD_SYSTEM "\n" : "";
	char *system = system_name();
	char *report = malloc(sizeof format + strlen(reason) + strlen(note) + strlen(advice) + strlen(system) + strlen(details));
	sprintf(report, format, reason, note, advice, system, details);
	report = hide_home(report);

	printf("\n%s\n", report);
	if (save_report(start_dir, report))
		printf("Laporan disimpan sebagai hasil-tes.txt di folder: %s\n", start_dir);
	else
		printf("Laporan tidak bisa disimpan sebagai hasil-tes.txt di folder: %s\n"
			"Sebagai gantinya, salin tulisan di atas.\n", start_dir);
	puts(next);
}

static int has_file(const char *folder, const char *name)
{
	struct stat info;
	return stat(join(folder, name), &info) == 0;
}

static int is_pob(const char *folder)
{
	return has_file(folder, "Launch.lua");
}

/* On Windows, Lua is loaded from this file. Linux does not need it, but finds PoB in the same way. */
static int has_lua(const char *folder)
{
	return has_file(folder, "lua51.dll");
}

/* A folder that is dragged onto the window arrives as its path, sometimes in quotes. */
static char *trim(char *line)
{
	static const char around[] = " \t\r\n\"";
	line += strspn(line, around);
	size_t length = strlen(line);
	while (length > 0 && strchr(around, line[length - 1]))
		line[--length] = '\0';
	return line;
}

/* Returns the full path of a folder, or of the folder that a file is in. NULL if there is no such path. */
static char *resolve_folder(const char *path)
{
	char *full = realpath(path, NULL);
	if (!full)
		return NULL;
	size_t length = strlen(full);
	if (length > 3 && full[length - 1] == SEPARATOR) /* Windows keeps it, and stat() may not accept it. */
		full[length - 1] = '\0';
	struct stat info;
	if (stat(full, &info) != 0)
		return NULL;
	return S_ISDIR(info.st_mode) ? full : folder_of(full);
}

/* Returns NULL when the player gives up. */
static char *ask_for_pob(void)
{
	static char line[4096];
	puts("\nFolder Path of Building (PoE2) belum ditemukan. Cara menunjukkannya:\n"
		"1. Klik kanan ikon Path of Building (PoE2), lalu pilih \"Buka lokasi file\" (\"Open file location\").\n"
		"   Kalau yang terbuka hanya berisi ikon, lakukan sekali lagi pada ikon di situ.\n"
		"2. Seret salah satu file dari folder itu ke jendela ini, misalnya Launch.lua.\n"
		"3. Tekan Enter.\n"
		"Kalau Path of Building (PoE2) belum dipasang, langsung tekan Enter.");
	fflush(stdout);
	while (read_line(line, sizeof line)) {
		char *path = trim(line);
		if (!*path)
			return NULL;
		char *folder = resolve_folder(path);
		if (folder && is_pob(folder))
			return folder;
		puts("Itu bukan dari folder Path of Building (PoE2). Coba lagi, atau langsung tekan Enter untuk berhenti.");
		fflush(stdout);
	}
	return NULL;
}

/* Returns NULL when there is no PoB. The folder can lack lua51.dll, but only if no other PoB has it. */
static char *find_pob(const char *argument, const char *program_dir)
{
	char *given = argument ? resolve_folder(argument) : NULL;
	if (argument && !(given && is_pob(given)))
		printf("Ini bukan folder Path of Building (PoE2): %s\n", argument);
	char *appdata = appdata_folder();
	char *installed = appdata ? join(appdata, "Path of Building Community (PoE2)") : NULL;

	char *candidates[] = { given, installed, strdup(program_dir) };
	char *incomplete = NULL;
	for (int i = 0; i < 3; i++) {
		if (!candidates[i] || !is_pob(candidates[i]))
			continue;
		if (has_lua(candidates[i]))
			return candidates[i];
		if (!incomplete)
			incomplete = candidates[i];
	}
	return incomplete ? incomplete : ask_for_pob();
}

/* Returns the exit code. */
static int self_test(const char *argument, const char *start_dir)
{
	prepare_console();
	begin_step(start_dir, "Mencari Path of Building (PoE2)");
	char *program_dir = folder_of(program_path());
	static const char *const files[] = { "engine/lua/selftest.lua", "reference.xml", "reference.json" };
	for (int i = 0; i < 3; i++) {
		if (!has_file(program_dir, files[i])) {
			fail(start_dir, "File program ini tidak lengkap.",
				"- Ekstrak semua isi zip ke satu folder, lalu buka program ini dari folder itu.",
				concat("Tidak ada: ", files[i], ""), RUN_AGAIN);
			return 2;
		}
	}
	char *pob_dir = find_pob(argument, program_dir);
	if (!pob_dir) {
		fail(start_dir, "Path of Building tidak ditemukan di laptop ini.",
			"- Pasang Path of Building (PoE2), buka sekali, dan simpan karaktermu di sana. "
			"Setelah itu jalankan tes ini lagi.\n"
			"- Kalau sudah terpasang, jalankan tes ini lagi dan ikuti petunjuk mencari foldernya.",
			"Folder PoB: tidak ada", RUN_AGAIN);
		return 3;
	}
	if (!has_lua(pob_dir)) {
		fail(start_dir, "File lua51.dll tidak ada di folder Path of Building (PoE2).",
			"- Mungkin file itu dihapus antivirus. Pasang ulang Path of Building (PoE2) dari halaman resminya, "
			"lalu jalankan tes ini lagi. Kalau masih sama, kirim laporan ini.",
			concat("Folder PoB: ", pob_dir, ""), RUN_AGAIN);
		return 2;
	}

	begin_step(start_dir, "Memuat mesin hitung Path of Building");
	const char *problem = "cannot open the PoB folder";
	lua_State *L = chdir(pob_dir) == 0 ? start_lua(&problem) : NULL;
	if (!L) {
		fail(start_dir, "Mesin Path of Building tidak bisa dimuat.",
			"- Coba buka Path of Building seperti biasa. Kalau di sana juga error, pasang ulang, "
			"lalu jalankan tes ini lagi. Kalau di sana normal, kirim laporan ini.", problem, SEND_IF_POB_WORKS);
		return 2;
	}
	char *script = realpath(join(program_dir, files[0]), NULL);
	char *error;
	int result = run_script(L, script, start_dir, 1, &pob_dir, &error);
	if (result >= 0)
		return result; /* selftest.lua has written the report. */
	fail(start_dir, "Tes berhenti karena error di program tes ini.", "- Kirim laporan ini.",
		error ? error : "selftest.lua ended without a result", SEND);
	return 2;
}

/* Whether <script.lua> can be a script of ours. PoB's own scripts, next to its Launch.lua, are
 * never run like this: then a player has dropped several files from the PoB folder on the icon. */
static int is_script(const char *path)
{
	size_t length = strlen(path);
	if (length < 4 || strcmp(path + length - 4, ".lua"))
		return 0;
	char *folder = resolve_folder(path);
	return !(folder && is_pob(folder));
}

/* For a player who started the program from its icon, maybe with something dropped on it. The
 * window closes when the program ends, so that has to wait until the player has read the result. */
static int run_in_own_window(int argc, char **argv)
{
	set_quick_edit(0);
	/* Not the working directory: after a drop on the icon that can be any folder, even PoB's. */
	char *report_dir = folder_of(program_path());
	int result = 2;
	if (argc <= 2) {
		result = self_test(argv[1], report_dir);
	} else {
		prepare_console();
		fail(report_dir, "Lebih dari satu file atau folder diseret ke program ini.",
			"- Klik dua kali program ini, tanpa menyeret apa pun. Kalau Path of Building tidak ditemukan, "
			"program ini menjelaskan cara menunjukkannya.", "Several arguments, and no script", RUN_AGAIN);
	}

	char line[8];
	puts("\nTekan Enter untuk menutup jendela ini.");
	fflush(stdout);
	set_quick_edit(1);
	clear_input();
	read_line(line, sizeof line);
	return result;
}

/* ---- Main ---------------------------------------------------------------- */

int main(int argc, char **argv)
{
	int is_option = argc > 1 && !strcmp(argv[1], "--selftest");
	if (argc == 1 || (argc == 2 && resolve_folder(argv[1])) || (argc > 2 && !is_option && !is_script(argv[2])))
		return run_in_own_window(argc, argv);

	char *start_dir = getcwd(NULL, 0);
	if (!start_dir) {
		fprintf(stderr, "pobhost: the working directory: %s\n", strerror(errno));
		return 1;
	}
	if (is_option)
		return self_test(argc > 2 ? argv[2] : NULL, start_dir);
	if (argc < 3) {
		fprintf(stderr, "usage: pobhost <pob-folder> <script.lua> [arguments...]\n"
			"       pobhost --selftest [pob-folder]\n"
			"       pobhost [pob-folder]\n");
		return 1;
	}

	/* Resolve the script against the starting folder before leaving it. */
	char *script = realpath(argv[2], NULL);
	if (!script) {
		fprintf(stderr, "pobhost: %s: %s\n", argv[2], strerror(errno));
		return 1;
	}
	if (chdir(argv[1]) != 0) {
		fprintf(stderr, "pobhost: %s: %s\n", argv[1], strerror(errno));
		return 1;
	}
	const char *problem;
	lua_State *L = start_lua(&problem);
	if (!L) {
		fprintf(stderr, "pobhost: %s\n", problem);
		return 1;
	}
	char *error;
	run_script(L, script, start_dir, argc - 3, argv + 3, &error);
	if (error)
		fprintf(stderr, "pobhost: %s\n", error);
	return error ? 1 : 0;
}
