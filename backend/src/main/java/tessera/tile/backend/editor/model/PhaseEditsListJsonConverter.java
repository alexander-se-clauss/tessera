package tessera.tile.backend.editor.model;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;
import java.util.List;

@Converter
public class PhaseEditsListJsonConverter implements AttributeConverter<List<PhaseEditsData>, String> {

    @Override
    public String convertToDatabaseColumn(List<PhaseEditsData> attribute) {
        return JsonSupport.writeValue(attribute == null ? List.of() : attribute);
    }

    @Override
    public List<PhaseEditsData> convertToEntityAttribute(String dbData) {
        return dbData == null ? List.of() : JsonSupport.readValue(dbData, JsonSupport.PHASE_EDITS_LIST);
    }
}
