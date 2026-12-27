#pragma once

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef void (*QGCCoreEventFn)(const char *path, const char *json);

char *qgc_core_get(const char *path);
char *qgc_core_get_fields(const char *path, const char *fields_csv);
char *qgc_core_set(const char *path, const char *value_json);
char *qgc_core_invoke(const char *path, const char *args_json);
void qgc_core_watch(const char *paths_csv);
void qgc_core_watch_client(const char *client, const char *paths_csv);
void qgc_core_set_event_handler(QGCCoreEventFn handler);
void qgc_core_free(char *text);

void qgc_core_settings_open(const char *path);
void qgc_core_set_map_cache_path(const char *path);
void qgc_core_set_application_name(const char *name);
void qgc_core_set_application_version(const char *version);
void qgc_core_gcs_position_source(const char *token);
void qgc_core_gcs_position_update(double latitude, double longitude, double altitude, double horizontal_accuracy_m, double vertical_accuracy_m, double direction_deg, double direction_accuracy_deg);
void qgc_core_gcs_position_error(int64_t code);
bool qgc_core_video_take_restart(int channel);
char *qgc_core_video_authorized_pipeline(int channel, const char *pipeline);

char *qgc_core_link_open(const char *config_json);
bool qgc_core_link_close(uint32_t id, const char *reason);

typedef struct QGCPacketRadioNative {
    char *(*devices)(void);
    bool (*start)(const char *adapter, uint8_t channel, int32_t channel_width, const char *key_path, char **error);
    void (*stop)(void);
    void (*poll)(int32_t *values);
    void (*adaptive)(bool enabled, int32_t tx_power);
    int64_t (*rtp_packets)(void);
    char *(*take_codec)(void);
    bool (*take_stopped)(void);
    void (*free)(char *text);
} QGCPacketRadioNative;

char *qgc_core_guided(const char *action_json);
char *qgc_core_mission(const char *request_json);

typedef struct QGCNativeDebugHooks {
    char *(*windows)(void);
    char *(*click)(const char *window, double x, double y);
    char *(*type)(const char *window, const char *text);
    char *(*probe)(const char *id, const char *action, const char *args_json);
    char *(*menu)(void);
    char *(*menu_invoke)(const char *path);
    char *(*bridge_stats)(void);
} QGCNativeDebugHooks;

void qgc_native_debug_install(const QGCNativeDebugHooks *hooks);

#ifdef __cplusplus
}
#endif
