package one.aircast.android.ui

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import one.aircast.android.R
import org.json.JSONObject
import java.io.File

private data class PagePlace(val ext: String, val path: String, val opened: String)

private fun extensionId(href: String): String = extensionPath(devicePath(href).path)?.id.orEmpty()

private val NOT_INSTALLED = DeviceBadge(DeviceLevel.Neutral, "This extension is not installed on this device.")

private const val NOTHING_SHOWN = "This extension shows nothing here right now."

private fun notRunning(name: String): DeviceBadge = DeviceBadge(DeviceLevel.Warn, "$name is not running.")

@Composable
private fun OpenExtension(onClick: () -> Unit) {
    TextButton(onClick = onClick, modifier = Modifier.padding(horizontal = 8.dp)) { Text("Open the extension →") }
}

@Composable
internal fun ExtensionMenuScreen(props: DeviceScreenProps) {
    ExtensionPageBody(props.href, "extensionpage") { view ->
        DeviceNotice(notRunning(view.name))
        OpenExtension { props.onOpen(view.settings) }
    }
}

@Composable
internal fun ExtensionSettingsScreen(props: DeviceScreenProps) {
    ExtensionPageBody(props.href, "extension") { view ->
        DeviceNotice(notRunning(view.name))
        ButtonRow { ActionButton("Start", DeviceRequest(DeviceMethod.POST, "/api/v1/extensions/${uriComponent(view.id)}/start"), "${view.name} started.") }
    }
}

@Composable
private fun ExtensionPageBody(href: String, page: String, away: @Composable (ExtensionPageView) -> Unit) {
    val view = deviceView("$page?id=${uriComponent(extensionId(href))}", ::parseExtensionPage)
    val shown = view?.page
    when {
        view == null -> FootNote("Waiting for the device to answer…")
        !view.installed -> DeviceNotice(NOT_INSTALLED)
        shown == null -> away(view)
        else -> {
            val place = PagePlace(view.id, devicePath(href).path, openedSection(href))
            if (shown.status.text.isNotEmpty()) Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) { DeviceBadgeText(shown.status) }
            if (shown.sections.isEmpty()) DeviceText(NOTHING_SHOWN)
            shown.sections.mapIndexed { index, section ->
                key(index) {
                    if (section.title.isEmpty()) PageBlocks(section.blocks, place) else DeviceSection(section.title) { PageBlocks(section.blocks, place) }
                }
            }
        }
    }
}

private fun blockKey(index: Int, block: PageBlock): String = if (block is PageBlock.Folded && block.key.isNotEmpty()) block.key else "$index"

@Composable
private fun PageBlocks(blocks: List<PageBlock>, place: PagePlace) {
    var active by remember { mutableStateOf<Int?>(null) }
    blocks.mapIndexed { index, block -> key(blockKey(index, block)) { BlockView(block, place, active) { active = it } } }
}

@Composable
private fun BlockView(block: PageBlock, place: PagePlace, active: Int?, onActive: (Int?) -> Unit) {
    when (block) {
        is PageBlock.Text -> DeviceText(block.text)
        is PageBlock.Alert -> DeviceNotice(block.notice)
        is PageBlock.Row -> BlockRow(block)
        is PageBlock.Details -> Column { block.details.map { DeviceFact(it.label, it.value) } }
        is PageBlock.Chart -> DeviceChart(block.chart)
        is PageBlock.Items -> if (block.items.isEmpty()) DeviceText(block.empty) else Column { block.items.mapIndexed { index, item -> key(index, item.title) { PageItemRow(item) } } }
        is PageBlock.Form -> PageFormView(block.form)
        is PageBlock.Address -> CopyRow("Address", deviceUrl(block.path))
        is PageBlock.Timeline -> Timeline(block.parts, active, onActive)
        is PageBlock.Lanes -> Lanes(place.ext, block.lanes, active)
        is PageBlock.Links -> PageLinks(block.links, place)
        is PageBlock.Folded -> FoldedView(block, place, if (block.key.isEmpty()) block.title else entryAnchor(block.key))
    }
}

@Composable
private fun FoldedView(block: PageBlock.Folded, place: PagePlace, anchor: String) {
    PartDisclosure(SetupPart(block.title, block.text, block.badge, block.open), anchor, place.opened) {
        block.toggle?.let { toggle ->
            DeviceSwitchRow(
                title = toggle.label,
                checked = toggle.on,
                on = formRequest(toggle.start),
                off = formRequest(toggle.stop),
                success = toggle.start.success,
                offSuccess = toggle.stop.success,
            )
        }
        PageBlocks(block.blocks, place)
    }
}

@Composable
private fun BlockRow(row: PageBlock.Row) {
    Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Column(Modifier.weight(1f)) {
            Text(row.title, style = MaterialTheme.typography.bodyLarge)
            if (row.text.isNotEmpty()) Text(row.text, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        row.badge?.let { DeviceBadgeText(it) }
        row.signal?.let { Text("$it%", style = MaterialTheme.typography.bodyLarge) }
    }
}

@Composable
private fun PageItemRow(item: PageItem) {
    Column(Modifier.fillMaxWidth().padding(vertical = 8.dp).semantics { contentDescription = item.title }) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(item.title, style = MaterialTheme.typography.bodyLarge, modifier = Modifier.weight(1f))
            if (item.at.isNotEmpty()) Text(item.at, style = MaterialTheme.typography.bodyMedium)
            item.badges.map { badge -> key(badge) { DeviceBadgeText(badge) } }
        }
        item.lines.map { Text(it, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(horizontal = 16.dp)) }
        val (plain, typed) = item.actions.partition { it.fields.isEmpty() }
        if (plain.isNotEmpty()) ButtonRow { plain.map { form -> key(form.label) { PlainForm(form) } } }
        typed.map { form -> key(form.label) { FieldsForm(form) } }
    }
}

@Composable
private fun PageLinks(links: List<BlockLink>, place: PagePlace) {
    val clipboard = LocalClipboardManager.current
    val notice = LocalChangeNotice.current
    val fly = deviceUrl("/fly/")
    ButtonRow {
        links.map { link ->
            key(link.label) {
                if (link.copy.isEmpty()) {
                    LinkButton(deviceUrl(link.path), link.label, look = LinkLook.Outlined)
                } else {
                    TextButton(onClick = {
                        clipboard.setText(AnnotatedString(entryLink(fly, place.path, link.copy)))
                        notice.show("Link copied — it opens straight here.", null)
                    }) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Icon(painterResource(R.drawable.ic_link), null, Modifier.size(18.dp))
                            Text(link.label)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PageFormView(form: PageForm) {
    if (form.fields.isEmpty()) ButtonRow { PlainForm(form) } else key(form.fields.map { it.value }) { FieldsForm(form) }
}

@Composable
private fun PlainForm(form: PageForm) {
    ActionButton(form.label, formRequest(form), form.success, formConfirm(form), tonal = !form.danger)
}

@Composable
private fun FieldsForm(form: PageForm) {
    val notice = LocalChangeNotice.current
    val scope = rememberCoroutineScope()
    var values by remember { mutableStateOf(emptyMap<String, String>()) }
    var files by remember { mutableStateOf(emptyMap<String, File>()) }
    var busy by remember { mutableStateOf(false) }
    var asking by remember { mutableStateOf(false) }
    var refusal by remember { mutableStateOf<DeviceRefusal?>(null) }
    val send = {
        busy = true
        refusal = null
        scope.launch {
            val parts = formParts(form, values)
            val refused = if (uploads(form)) {
                deviceUpload(form.method, form.path, files.map { DevicePart(it.key, it.value) } + parts.filter { it.value.isNotBlank() }.map { DevicePart(it.key, value = it.value) }).refusal
            } else {
                deviceCall(form.method, form.path, JSONObject(parts))
            }
            busy = false
            refusal = refused
            if (refused == null) {
                if (form.success.isNotEmpty()) notice.show(form.success, null)
                values = emptyMap()
                files = emptyMap()
            }
        }
    }
    val submit = {
        val missing = missingField(form, values, files)
        when {
            missing != null -> refusal = DeviceRefusal(if (missing.type == "file") "Choose a file." else "Fill this in.", missing.name)
            form.confirm.isEmpty() -> send()
            else -> asking = true
        }
    }
    val elsewhere = refusal?.takeIf { refused -> form.fields.none { it.name == refused.field && it.type !in setOf("select", "checkbox") } }
    Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        form.fields.map { field ->
            key(field.name) {
                PageFieldInput(
                    field = field,
                    value = values[field.name] ?: field.value,
                    file = files[field.name],
                    refusal = refusal?.takeIf { it.field == field.name }?.message,
                    onValue = { values = values + (field.name to it) },
                    onFile = { picked -> files = picked?.let { files + (field.name to it) } ?: (files - field.name) },
                )
            }
        }
        if (form.note.isNotEmpty()) Text(form.note, style = MaterialTheme.typography.bodyMedium)
        elsewhere?.let { Text(it.message, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error) }
        if (form.danger) {
            Button(onClick = { submit() }, enabled = !busy, colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error, contentColor = MaterialTheme.colorScheme.onError)) { Text(form.label) }
        } else {
            FilledTonalButton(onClick = { submit() }, enabled = !busy) { Text(if (busy && uploads(form)) "Uploading…" else form.label) }
        }
    }
    formConfirm(form)?.takeIf { asking }?.let { confirm -> ConfirmDialog(confirm, { send() }) { asking = false } }
}

@Composable
private fun PageFieldInput(field: PageField, value: String, file: File?, refusal: String?, onValue: (String) -> Unit, onFile: (File?) -> Unit) {
    val supporting = refusal ?: field.hint
    when (field.type) {
        "checkbox" -> Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Checkbox(checked = value.isNotEmpty(), onCheckedChange = { onValue(if (it) "1" else "") }, modifier = Modifier.semantics { contentDescription = field.label })
            Text(field.label, style = MaterialTheme.typography.bodyLarge)
        }
        "select" -> DeviceSelect(field.label, value, field.options, onValue)
        "file" -> FilePick(field, file, refusal, onFile)
        "password" -> SecretField(field.label, value, onValue, placeholder = field.placeholder, isError = refusal != null, supportingText = supporting)
        else -> OutlinedTextField(
            value = value,
            onValueChange = onValue,
            label = { Text(field.label) },
            placeholder = field.placeholder.takeIf { it.isNotEmpty() }?.let { { Text(it) } },
            singleLine = true,
            isError = refusal != null,
            supportingText = supporting.takeIf { it.isNotEmpty() }?.let { { Text(it) } },
            keyboardOptions = KeyboardOptions(keyboardType = if (field.type == "number") KeyboardType.Number else KeyboardType.Text, autoCorrectEnabled = false),
            modifier = Modifier.fillMaxWidth(),
        )
    }
}

private fun staged(context: Context, uri: Uri): File? = runCatching {
    val name = context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
        if (cursor.moveToFirst()) cursor.getString(0) else null
    }.orEmpty().replace('/', '_')
    File(context.cacheDir, name).takeIf { target -> context.contentResolver.openInputStream(uri)?.use { source -> target.outputStream().use { source.copyTo(it) } } != null }
}.getOrNull()

@Composable
private fun FilePick(field: PageField, file: File?, refusal: String?, onPick: (File?) -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        uri?.let { chosen -> scope.launch { onPick(withContext(Dispatchers.IO) { staged(context, chosen) }) } }
    }
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(field.label, style = MaterialTheme.typography.bodyLarge)
        OutlinedButton(onClick = { picker.launch(arrayOf("*/*")) }, modifier = Modifier.semantics { contentDescription = field.label }) { Text(file?.name ?: "Choose a file") }
        when {
            refusal != null -> Text(refusal, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error)
            field.hint.isNotEmpty() -> Text(field.hint, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
internal fun CameraExtensionSections(camera: String, extensions: List<CameraExtension>, opened: String, onOpen: (String) -> Unit) {
    extensions.map { ext ->
        key(ext.id) {
            if (ext.running) {
                val place = PagePlace(ext.id, cameraSectionHref(camera, ""), opened)
                ext.blocks.mapIndexed { index, block -> key(blockKey(index, block)) { FoldedView(block, place, cameraAnchor(ext.id, block.key)) } }
            } else {
                PartDisclosure(SetupPart(ext.name, "Not running.", null, open = false), cameraAnchor(ext.id, ""), opened) {
                    DeviceNotice(notRunning(ext.name))
                    OpenExtension { onOpen(ext.href) }
                }
            }
        }
    }
}

@Composable
internal fun ExtensionsScreen(props: DeviceScreenProps) {
    val extensions = deviceView("extensions", ::parseExtensionList) ?: return FootNote("Waiting for the device to answer…")
    extensions.map { ext ->
        key(ext.id) {
            SetupRow(
                title = ext.name,
                status = ext.state,
                icon = R.drawable.ic_layers,
                state = if (ext.level == DeviceLevel.Blocked) SetupState.NeedsAttention else SetupState.Neutral,
                onClick = { props.onOpen("/extensions/${uriComponent(ext.id)}/settings") },
            )
        }
    }
    ButtonRow { LinkButton(deviceUrl("/extensions"), if (extensions.isEmpty()) "Get extensions" else "Manage extensions", external = true) }
}
