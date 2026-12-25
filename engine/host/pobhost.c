/*
 * pobhost <pob-folder> <script.lua> [arguments...]
 *
 * Runs a Lua script inside the PoB folder with the LuaJIT that PoB's syntax
 * needs. The script receives the arguments as `...` and finds what plain Lua
 * cannot do in the global table `host`:
 *
 *   host.scriptDir        folder of the script
 *   host.startDir         working directory the program was started in
 *   host.listdir(path)    {{name = string, isDir = boolean}...} or nil, message
 *   host.documents()      the user's Documents folder, or nil
 *   host.appdata()        the user's application data folder, or nil
 *   host.home()           the user's home folder, or nil
 *   host.clock()          seconds of real time since some fixed moment
 *
 * A Lua error is printed to stderr with a traceback and gives exit code 1.
 *
 * pobhost --selftest [pob-folder]
 *
 * Finds PoB, if needed with the player's help, and runs engine/lua/selftest.lua
 * from the folder of this program. PoB has to be found here and not in Lua,
 * because on Windows Lua itself comes from the PoB folder. The result is in
 * hasil-tes.txt in the starting folder, and in the exit code: 0 passed,
 * 2 failed, 3 PoB not found.
 */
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

static char *join(const char *folder, const char *name)
{
	char *path = malloc(strlen(folder) + strlen(name) + 2);
	sprintf(path, "%s/%s", folder, name);
	return path;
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
	X(lua_objlen) X(lua_pcall) X(lua_pushboolean) X(lua_pushcclosure) \
	X(lua_pushfstring) X(lua_pushnil) X(lua_pushnumber) X(lua_pushstring) \
	X(lua_rawseti) X(lua_setfield) X(lua_settop) X(lua_tolstring)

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
	wcscat(path, L"\\lua51.dll");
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

static void prepare_console(void)
{
	SetConsoleOutputCP(CP_UTF8);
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

static void prepare_console(void)
{
}

static int read_line(char *line, int size)
{
	return fgets(line, size, stdin) != NULL;
}

#endif

/* ---- The host table ------------------------------------------------------ */

/* Pushes nil for NULL. */
static int push_folder(lua_State *L, char *path)
{
	lua_pushstring(L, path);
	free(path);
	return 1;
}

static int host_documents(lua_State *L)
{
	return push_folder(L, documents_folder());
}

static int host_appdata(lua_State *L)
{
	return push_folder(L, appdata_folder());
}

static int host_home(lua_State *L)
{
	return push_folder(L, home_folder());
}

static int host_clock(lua_State *L)
{
	lua_pushnumber(L, seconds());
	return 1;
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
	lua_pushstring(L, script_dir);
	lua_setfield(L, -2, "scriptDir");
	lua_pushstring(L, start_dir);
	lua_setfield(L, -2, "startDir");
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
	lua_setglobal(L, "host");
}

/* Cuts the last part off a path that realpath() or the system returned. */
static char *folder_of(char *path)
{
	*strrchr(path, SEPARATOR) = '\0';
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

/* Returns the exit code. */
static int run_script(lua_State *L, const char *script, const char *start_dir, int argc, char **argv)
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
		status = lua_pcall(L, argc, 0, 1);
	}
	if (status != 0)
		fprintf(stderr, "pobhost: %s\n", lua_tostring(L, -1));
	lua_close(L);
	return status == 0 ? 0 : 1;
}

/* ---- Self-test ----------------------------------------------------------- */

static int exists(const char *path)
{
	struct stat info;
	return stat(path, &info) == 0;
}

static int is_pob(const char *folder)
{
#ifdef _WIN32
	if (!exists(join(folder, "lua51.dll")))
		return 0;
#endif
	return exists(join(folder, "Launch.lua"));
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

/* Returns NULL when the player gives up. */
static char *ask_for_pob(void)
{
	static char line[4096];
	puts("Folder Path of Building (PoE2) belum ditemukan.\n"
		"Buka File Explorer, seret folder Path of Building ke jendela ini, lalu tekan Enter.\n"
		"Kalau Path of Building belum dipasang, langsung tekan Enter.");
	fflush(stdout);
	while (read_line(line, sizeof line)) {
		char *folder = trim(line);
		if (!*folder)
			return NULL;
		if (is_pob(folder))
			return realpath(folder, NULL);
		puts("Itu bukan folder Path of Building. Coba lagi, atau langsung tekan Enter untuk berhenti.");
		fflush(stdout);
	}
	return NULL;
}

static char *find_pob(const char *argument, const char *program_dir)
{
	if (argument) {
		if (is_pob(argument))
			return realpath(argument, NULL);
		printf("Ini bukan folder Path of Building: %s\n", argument);
	}
	char *appdata = appdata_folder();
	if (appdata) {
		char *installed = join(appdata, "Path of Building Community (PoE2)");
		if (is_pob(installed))
			return installed;
	}
	if (is_pob(program_dir))
		return strdup(program_dir);
	return ask_for_pob();
}

/* Reports why the test could not start. After that, selftest.lua writes the report. */
static void write_report(const char *start_dir, const char *reason, const char *advice, const char *details)
{
	char report[2000];
	snprintf(report, sizeof report, "HASIL: GAGAL\n\n%s\n\nCatatan\n%s\n%s%s%s", reason, advice,
		details ? "\nRincian untuk pembuat program\n" : "", details ? details : "", details ? "\n" : "");

	FILE *file = fopen(join(start_dir, "hasil-tes.txt"), "w");
	int saved = file && fputs(report, file) >= 0;
	if (file && fclose(file) != 0)
		saved = 0;
	printf("\n%s\n", report);
	if (saved)
		printf("Laporan disimpan sebagai hasil-tes.txt di folder: %s\n", start_dir);
	else
		printf("Laporan tidak bisa disimpan sebagai hasil-tes.txt di folder: %s\n"
			"Salin tulisan di atas, lalu kirim.\n", start_dir);
}

/* Returns the exit code. */
static int self_test(const char *argument, const char *start_dir)
{
	prepare_console();
	char *program_dir = folder_of(program_path());
	char *script = join(program_dir, "engine/lua/selftest.lua");
	if (!exists(script)) {
		write_report(start_dir, "File program ini tidak lengkap.",
			"- Ekstrak semua isi zip ke satu folder, lalu buka program ini dari folder itu.", NULL);
		return 2;
	}
	char *pob_dir = find_pob(argument, program_dir);
	if (!pob_dir) {
		write_report(start_dir, "Path of Building tidak ditemukan di laptop ini.",
			"- Pasang Path of Building untuk PoE2, buka sekali, dan simpan karaktermu di sana. "
			"Setelah itu jalankan tes ini lagi.\n"
			"- Kalau sudah terpasang, jalankan tes ini lagi dan seret folder Path of Building ke "
			"jendela tes saat diminta.", NULL);
		return 3;
	}

	const char *problem = "cannot open the PoB folder";
	lua_State *L = chdir(pob_dir) == 0 ? start_lua(&problem) : NULL;
	if (!L) {
		write_report(start_dir, "Mesin Path of Building tidak bisa dimuat.",
			"- Coba buka Path of Building seperti biasa. Kalau tidak bisa terbuka juga, pasang ulang, "
			"lalu jalankan tes ini lagi.", problem);
		return 2;
	}
	fflush(stdout); /* On Windows, Lua writes through another C library. */
	run_script(L, realpath(script, NULL), start_dir, 1, &pob_dir);
	return 2; /* selftest.lua ends the program itself, unless it breaks. */
}

/* ---- Main ---------------------------------------------------------------- */

int main(int argc, char **argv)
{
	char *start_dir = getcwd(NULL, 0);
	if (!start_dir) {
		fprintf(stderr, "pobhost: the working directory: %s\n", strerror(errno));
		return 1;
	}
	if (argc > 1 && !strcmp(argv[1], "--selftest"))
		return self_test(argc > 2 ? argv[2] : NULL, start_dir);
	if (argc < 3) {
		fprintf(stderr, "usage: pobhost <pob-folder> <script.lua> [arguments...]\n"
			"       pobhost --selftest [pob-folder]\n");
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
	return run_script(L, script, start_dir, argc - 3, argv + 3);
}
